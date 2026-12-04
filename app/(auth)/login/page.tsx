"use client";

import Link from "next/link";
import { signIn as signInWithAuthJs } from "next-auth/react";
import {
  startTransition,
  useActionState,
  useCallback,
  useEffect,
  useState,
} from "react";

import { FirebaseProviderActions } from "@/components/auth/firebase-provider-actions";
import { TurnstileField } from "@/components/auth/turnstile-field";
import { AuthForm } from "@/components/chat/auth-form";
import { SubmitButton } from "@/components/chat/submit-button";
import { toast } from "@/components/chat/toast";
import {
  isFirebaseConfigured,
  isFirebaseCurrentUserEmailVerified,
  prepareFirebaseIdTokenForSupabase,
  requestPasswordResetFirebase,
  sendEmailVerificationFirebase,
  signInWithEmailFirebase,
} from "@/lib/firebase/client";
import { resolvePostAuthDestination } from "@/lib/idealy/post-login-redirect";
import { type LoginActionState, login } from "../actions";

const loginMessageKeys = {
  confirmation_required: "auth.confirmationRequired",
  invalid_credentials: "auth.invalidCredentials",
  invalid_data: "auth.invalidData",
  service_unavailable: "auth.serviceUnavailable",
  turnstile_failed: "auth.turnstileFailed",
} as const;

function extractErrorCode(error: unknown): string {
  if (typeof error === "object" && error !== null) {
    if (
      "code" in error &&
      typeof (error as { code: unknown }).code === "string"
    ) {
      const { code } = error as { code: string };
      return code;
    }
    if (
      "message" in error &&
      typeof (error as { message: unknown }).message === "string"
    ) {
      const { message } = error as { message: string };
      return message;
    }
  }
  return "";
}

import { useTranslation } from "@/lib/i18n/provider";

export default function Page() {
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [isSuccessful, setIsSuccessful] = useState(false);
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [firebaseError, setFirebaseError] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [emailVerificationRequired, setEmailVerificationRequired] =
    useState(false);
  const [isResendingVerification, setIsResendingVerification] = useState(false);
  const turnstileClientEnabled = Boolean(
    process.env.NEXT_PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY?.trim()
  );

  const [state, formAction] = useActionState<LoginActionState, FormData>(
    login,
    { status: "idle" }
  );

  const feedback =
    firebaseError ??
    (state.status in loginMessageKeys
      ? t(loginMessageKeys[state.status as keyof typeof loginMessageKeys])
      : null);

  const getSafeCallbackUrl = useCallback(() => {
    if (typeof window === "undefined") {
      return "/studio";
    }

    const callbackUrl = new URLSearchParams(window.location.search).get(
      "callbackUrl"
    );

    if (!callbackUrl?.startsWith("/")) {
      return "/studio";
    }
    try {
      const destination = new URL(callbackUrl, window.location.origin);
      if (destination.origin !== window.location.origin) {
        return "/studio";
      }
      return `${destination.pathname}${destination.search}${destination.hash}`;
    } catch {
      return "/studio";
    }
  }, []);

  const getDestinationUrl = useCallback(() => {
    const callbackUrl = getSafeCallbackUrl();
    return callbackUrl || "/studio";
  }, [getSafeCallbackUrl]);
  const getOnboardingUrl = useCallback(() => {
    const destination = getDestinationUrl();
    // Always let the onboarding route decide whether this account still needs
    // setup; completed accounts are redirected to this safe in-app destination.
    if (
      destination === "/onboarding" ||
      destination.startsWith("/onboarding?")
    ) {
      return destination;
    }
    return `/onboarding?next=${encodeURIComponent(destination)}`;
  }, [getDestinationUrl]);

  const handlePasswordReset = async () => {
    const normalizedEmail = email.trim();
    if (!normalizedEmail) {
      toast({ description: t("auth.emailRequiredForReset"), type: "error" });
      return;
    }
    if (!isFirebaseConfigured()) {
      toast({ description: t("auth.passwordResetUnavailable"), type: "error" });
      return;
    }
    setIsResettingPassword(true);
    try {
      await requestPasswordResetFirebase(normalizedEmail);
      toast({ description: t("auth.passwordResetSent"), type: "success" });
    } catch {
      toast({ description: t("auth.passwordResetFailed"), type: "error" });
    } finally {
      setIsResettingPassword(false);
    }
  };

  useEffect(() => {
    if (state.status === "invalid_credentials") {
      toast({
        description: t("auth.invalidCredentials"),
        type: "error",
      });
    } else if (state.status === "confirmation_required") {
      toast({
        description: t("auth.confirmationRequired"),
        type: "error",
      });
    } else if (state.status === "service_unavailable") {
      toast({
        description: t("auth.serviceUnavailable"),
        type: "error",
      });
    } else if (state.status === "invalid_data") {
      toast({
        description: t("auth.invalidData"),
        type: "error",
      });
    } else if (state.status === "success") {
      setIsSuccessful(true);
      void resolvePostAuthDestination(
        getOnboardingUrl(),
        getDestinationUrl()
      ).then((target) => {
        window.location.replace(target);
      });
    }
  }, [getDestinationUrl, getOnboardingUrl, state.status, t]);

  const handleSubmit = async (formData: FormData) => {
    setEmail(String(formData.get("email") ?? ""));
    setFirebaseError(null);
    setEmailVerificationRequired(false);

    if (
      turnstileClientEnabled &&
      !String(formData.get("turnstileToken") ?? "").trim()
    ) {
      setFirebaseError(t("auth.turnstileRequiredForLogin"));
      return;
    }

    if (!isFirebaseConfigured()) {
      startTransition(() => {
        formAction(formData);
      });
      setTurnstileToken("");
      return;
    }

    let idToken: string;
    try {
      idToken = await signInWithEmailFirebase(
        String(formData.get("email") ?? "").trim(),
        String(formData.get("password") ?? "")
      );
    } catch (error) {
      const code = extractErrorCode(error);
      if (code === "auth/too-many-requests") {
        setFirebaseError(t("auth.tooManyLoginAttempts"));
        setTurnstileToken("");
        return;
      }
      if (code === "auth/invalid-email") {
        setFirebaseError(t("auth.invalidEmail"));
        setTurnstileToken("");
        return;
      }

      // Firebase rejected the credentials before the Turnstile token reached
      // Auth.js. The server action can safely validate it for the fallback path.
      startTransition(() => {
        formAction(formData);
      });
      setTurnstileToken("");
      return;
    }

    if (!isFirebaseCurrentUserEmailVerified()) {
      setEmailVerificationRequired(true);
      setFirebaseError(t("auth.emailNotVerified"));
      return;
    }

    try {
      const supabaseIdToken = await prepareFirebaseIdTokenForSupabase(idToken);
      const result = await signInWithAuthJs("firebase", {
        idToken: supabaseIdToken,
        redirect: false,
        turnstileToken: String(formData.get("turnstileToken") ?? ""),
      });

      setTurnstileToken("");
      if (!result || result.error || result.ok === false) {
        // The challenge may already have been consumed by Auth.js: never
        // submit the same single-use token again through the fallback action.
        setFirebaseError(t("auth.sessionCreationFailed"));
        return;
      }

      setIsSuccessful(true);
      const target = await resolvePostAuthDestination(
        getOnboardingUrl(),
        getDestinationUrl()
      );
      window.location.replace(target);
    } catch {
      setTurnstileToken("");
      setFirebaseError(t("auth.secureLoginFailed"));
    }
  };

  const handleResendVerification = async () => {
    if (turnstileClientEnabled && !turnstileToken) {
      setFirebaseError(t("auth.turnstileRequiredForResend"));
      return;
    }

    setIsResendingVerification(true);
    try {
      const response = await fetch("/api/auth/turnstile/verify", {
        body: JSON.stringify({ action: "login", token: turnstileToken }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });
      if (!response.ok) {
        setFirebaseError(t("auth.turnstileExpired"));
        setTurnstileToken("");
        return;
      }

      await sendEmailVerificationFirebase();
      setFirebaseError(null);
      toast({ description: t("auth.verificationResent"), type: "success" });
      setTurnstileToken("");
    } catch {
      setFirebaseError(t("auth.verificationResendFailed"));
      setTurnstileToken("");
    } finally {
      setIsResendingVerification(false);
    }
  };

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">
        {t("auth.loginTitle", "Welcome back to Idealy")}
      </h1>
      <p className="text-sm text-muted-foreground">
        {t(
          "auth.loginSubtitle",
          "Access your workspaces and continue building."
        )}
      </p>
      {feedback ? (
        <div
          aria-live="polite"
          className="rounded-xl border border-destructive/40 bg-destructive/10 p-3.5 text-sm text-destructive flex flex-col gap-1.5 shadow-sm"
          role="alert"
        >
          <div className="flex items-center gap-2 font-medium">
            <span className="size-2 rounded-full bg-destructive animate-pulse shrink-0" />
            <span>{feedback}</span>
          </div>
          {state.status === "invalid_credentials" ? (
            <p className="text-xs text-muted-foreground/90 pl-4">
              {t(
                "auth.googleAccountHint",
                'If your account was created with Google, you can click "Continue with Google" below.'
              )}
            </p>
          ) : null}
        </div>
      ) : null}
      <TurnstileField
        action="login"
        onChange={setTurnstileToken}
        value={turnstileToken}
      />
      <AuthForm
        action={handleSubmit}
        defaultEmail={email}
        onEmailChange={setEmail}
      >
        <input name="turnstileToken" type="hidden" value={turnstileToken} />
        <div className="-mt-2 flex justify-end">
          <button
            className="min-h-9 rounded-lg px-2 text-xs text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
            disabled={isResettingPassword}
            onClick={handlePasswordReset}
            type="button"
          >
            {isResettingPassword
              ? t("auth.sendingReset", "Sending link…")
              : t("auth.forgotPassword", "Forgot your password?")}
          </button>
        </div>
        <SubmitButton isSuccessful={isSuccessful}>
          {t("auth.submitLogin", "Sign in")}
        </SubmitButton>
        <p className="text-center text-[13px] text-muted-foreground">
          {t("auth.noAccount", "Don't have an account?")}{" "}
          <Link
            className="text-foreground underline-offset-4 hover:underline"
            href="/register"
            prefetch={true}
          >
            {t("auth.submitRegister", "Create an account")}
          </Link>
        </p>
      </AuthForm>
      {emailVerificationRequired ? (
        <button
          className="min-h-10 rounded-xl border border-border/60 px-3 text-xs font-medium text-foreground transition hover:bg-muted disabled:opacity-60"
          disabled={isResendingVerification}
          onClick={handleResendVerification}
          type="button"
        >
          {isResendingVerification
            ? t("auth.sendingVerification", "Sending…")
            : t("auth.resendVerification", "Resend confirmation email")}
        </button>
      ) : null}
      <FirebaseProviderActions
        nextPath={getOnboardingUrl()}
        onTurnstileTokenChange={setTurnstileToken}
        turnstileToken={turnstileToken}
      />
    </>
  );
}

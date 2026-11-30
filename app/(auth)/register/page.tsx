"use client";

import Link from "next/link";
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
  prepareFirebaseIdTokenForSupabase,
  sendEmailVerificationFirebase,
  signUpWithEmailFirebase,
} from "@/lib/firebase/client";
import { isIdealyWay } from "@/lib/idealy/product-contract";
import { type RegisterActionState, register } from "../actions";

const registerMessageKeys = {
  confirmation_required: "auth.accountCreatedSignInFailed",
  invalid_credentials: "auth.accountCreatedSignInFailed",
  invalid_data: "auth.invalidData",
  pending_confirmation: "auth.pendingConfirmation",
  service_unavailable: "auth.registrationUnavailable",
  turnstile_failed: "auth.turnstileFailed",
  user_exists: "auth.accountExists",
} as const;

function firebaseErrorCode(error: unknown) {
  if (typeof error === "object" && error !== null) {
    if (
      "code" in error &&
      typeof (error as { code: unknown }).code === "string"
    ) {
      return (error as { code: string }).code;
    }
    if (
      "message" in error &&
      typeof (error as { message: unknown }).message === "string"
    ) {
      return (error as { message: string }).message;
    }
  }
  return "";
}

import { useTranslation } from "@/lib/i18n/provider";

export default function Page() {
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [isSuccessful, setIsSuccessful] = useState(false);
  const [firebaseError, setFirebaseError] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [pendingConfirmation, setPendingConfirmation] = useState(false);
  const turnstileClientEnabled = Boolean(
    process.env.NEXT_PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY?.trim()
  );

  const handleTermsChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setTermsAccepted(e.target.checked);
    },
    []
  );

  const [state, formAction] = useActionState<RegisterActionState, FormData>(
    register,
    { status: "idle" }
  );

  const legacyFeedback =
    state.status in registerMessageKeys
      ? t(registerMessageKeys[state.status as keyof typeof registerMessageKeys])
      : null;
  const feedback = firebaseError ?? legacyFeedback;
  const isPositiveFeedback =
    !firebaseError && state.status === "pending_confirmation";

  const getOnboardingUrl = useCallback(() => {
    if (typeof window === "undefined") {
      return "/onboarding";
    }

    const params = new URLSearchParams(window.location.search);
    const selectedWay = params.get("way");
    const requestedNext = params.get("next") ?? params.get("callbackUrl");
    const safeNext =
      requestedNext?.startsWith("/") &&
      !requestedNext.startsWith("//") &&
      !requestedNext.startsWith("/onboarding")
        ? requestedNext
        : "/studio";
    const onboarding = new URLSearchParams();
    onboarding.set("next", safeNext);
    if (isIdealyWay(selectedWay)) {
      onboarding.set("way", selectedWay);
    }
    for (const key of ["plan", "level", "cycle", "power"]) {
      const value = params.get(key);
      if (value && value.length <= 32) {
        onboarding.set(key, value);
      }
    }
    const query = onboarding.toString();
    return query ? `/onboarding?${query}` : "/onboarding";
  }, []);

  useEffect(() => {
    if (state.status === "user_exists") {
      toast({
        description: t("auth.accountExists"),
        type: "error",
      });
    } else if (
      state.status === "invalid_credentials" ||
      state.status === "confirmation_required"
    ) {
      toast({
        description: t("auth.accountCreatedSignInFailed"),
        type: "error",
      });
    } else if (state.status === "service_unavailable") {
      toast({
        description: t("auth.registrationUnavailable"),
        type: "error",
      });
    } else if (state.status === "pending_confirmation") {
      toast({
        description: t("auth.pendingConfirmation"),
        type: "success",
      });
    } else if (state.status === "invalid_data") {
      toast({
        description: t("auth.invalidData"),
        type: "error",
      });
    } else if (state.status === "success") {
      toast({ description: t("auth.accountCreated"), type: "success" });
      setIsSuccessful(true);
      window.location.replace(getOnboardingUrl());
    }
  }, [getOnboardingUrl, state.status, t]);

  const handleSubmit = async (formData: FormData) => {
    const emailValue = String(formData.get("email") ?? "")
      .trim()
      .toLowerCase();
    const passwordValue = String(formData.get("password") ?? "");
    setEmail(emailValue);
    setFirebaseError(null);
    setPendingConfirmation(false);

    if (formData.get("terms") !== "on") {
      setFirebaseError(t("auth.termsRequired"));
      return;
    }

    if (
      turnstileClientEnabled &&
      !String(formData.get("turnstileToken") ?? "").trim()
    ) {
      setFirebaseError(t("auth.turnstileRequiredForRegister"));
      return;
    }

    if (!isFirebaseConfigured()) {
      startTransition(() => {
        formAction(formData);
      });
      setTurnstileToken("");
      return;
    }

    try {
      const preflight = await fetch("/api/auth/register/preflight", {
        body: JSON.stringify({
          email: emailValue,
          turnstileToken: String(formData.get("turnstileToken") ?? ""),
        }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });
      const result = (await preflight.json().catch(() => ({}))) as {
        error?: string;
        status?: string;
      };
      setTurnstileToken("");

      if (preflight.status === 409 || result.status === "user_exists") {
        setFirebaseError(t("auth.accountExistsAction"));
        return;
      }
      if (!preflight.ok) {
        setFirebaseError(
          result.error === "turnstile_failed"
            ? t("auth.turnstileFailed")
            : t("auth.registrationUnavailable")
        );
        return;
      }
    } catch {
      setTurnstileToken("");
      setFirebaseError(t("auth.registrationUnavailable"));
      return;
    }

    try {
      const idToken = await signUpWithEmailFirebase(emailValue, passwordValue);
      await prepareFirebaseIdTokenForSupabase(idToken);
      try {
        await sendEmailVerificationFirebase();
      } catch {
        setPendingConfirmation(true);
        setFirebaseError(t("auth.registrationConfirmationEmailFailed"));
        return;
      }

      setPendingConfirmation(true);
      setIsSuccessful(true);
      toast({ description: t("auth.pendingConfirmation"), type: "success" });
    } catch (error) {
      const code = firebaseErrorCode(error);
      if (code === "auth/email-already-in-use") {
        setFirebaseError(t("auth.accountExistsAction"));
        return;
      }
      if (code === "auth/invalid-email" || code === "auth/weak-password") {
        setFirebaseError(t("auth.invalidData"));
        return;
      }
      setFirebaseError(t("auth.registrationUnavailable"));
    }
  };

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">
        {t("auth.registerTitle", "Create your Idealy workspace")}
      </h1>
      <p className="text-sm text-muted-foreground">
        {t("auth.registerSubtitle", "Turn your next idea into a real product.")}
      </p>
      {feedback ? (
        <div
          aria-live="polite"
          className={
            isPositiveFeedback
              ? "rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-sm text-emerald-700 dark:text-emerald-300 flex flex-col gap-1 shadow-sm"
              : "rounded-xl border border-destructive/40 bg-destructive/10 p-3.5 text-sm text-destructive flex flex-col gap-1.5 shadow-sm"
          }
          role={isPositiveFeedback ? "status" : "alert"}
        >
          <div className="flex items-center gap-2 font-medium">
            <span
              className={
                isPositiveFeedback
                  ? "size-2 rounded-full bg-emerald-500 animate-pulse shrink-0"
                  : "size-2 rounded-full bg-destructive animate-pulse shrink-0"
              }
            />
            <span>{feedback}</span>
          </div>
          {state.status === "user_exists" ? (
            <div className="flex items-center gap-2 text-xs pt-1 pl-4">
              <Link
                className="font-semibold text-foreground underline underline-offset-2 hover:opacity-80"
                href="/login"
                prefetch={true}
              >
                {t("auth.goToLogin")}
              </Link>
            </div>
          ) : null}
        </div>
      ) : null}
      <TurnstileField
        action="register"
        onChange={setTurnstileToken}
        value={turnstileToken}
      />
      {pendingConfirmation ? (
        <div
          className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-foreground"
          role="status"
        >
          <p className="font-semibold">{t("auth.verifyEmailHeading")}</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {t("auth.verifyEmailSent")} {email}.
          </p>
          <Link
            className="mt-3 inline-flex text-xs font-semibold underline underline-offset-4"
            href="/login"
          >
            {t("auth.emailConfirmedSignIn")}
          </Link>
        </div>
      ) : (
        <AuthForm
          action={handleSubmit}
          defaultEmail={email}
          passwordAutoComplete="new-password"
        >
          <input name="turnstileToken" type="hidden" value={turnstileToken} />
          <label className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground cursor-pointer select-none">
            <input
              checked={termsAccepted}
              className="mt-0.5 size-4 shrink-0 accent-foreground cursor-pointer"
              name="terms"
              onChange={handleTermsChange}
              required
              type="checkbox"
            />
            <span>
              {t("auth.termsPrefix", "I accept the")}{" "}
              <Link
                className="text-foreground underline"
                href="/terms"
                prefetch={true}
              >
                {t("auth.termsLink", "terms of service")}
              </Link>{" "}
              {t("auth.termsConnector", "and")}{" "}
              <Link
                className="text-foreground underline"
                href="/privacy"
                prefetch={true}
              >
                {t("auth.privacyLink", "privacy policy")}
              </Link>
              .
            </span>
          </label>
          <SubmitButton isSuccessful={isSuccessful}>
            {t("auth.submitRegister", "Create account")}
          </SubmitButton>
          <p className="text-center text-[13px] text-muted-foreground">
            {t("auth.haveAccount", "Already have an account?")}{" "}
            <Link
              className="text-foreground underline-offset-4 hover:underline"
              href="/login"
              prefetch={true}
            >
              {t("auth.submitLogin", "Sign in")}
            </Link>
          </p>
        </AuthForm>
      )}
      {pendingConfirmation ? null : (
        <FirebaseProviderActions
          nextPath={getOnboardingUrl()}
          onTurnstileTokenChange={setTurnstileToken}
          requireTerms={true}
          termsAccepted={termsAccepted}
          turnstileToken={turnstileToken}
        />
      )}
    </>
  );
}

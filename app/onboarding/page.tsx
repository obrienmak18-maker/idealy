import { redirect } from "next/navigation";
import { Suspense } from "react";
import { auth } from "@/app/(auth)/auth";
import { OnboardingFlow } from "@/components/onboarding/onboarding-flow";
import { getMyIdealyOnboardingStatus } from "@/lib/idealy/backend-adapter";

function OnboardingFallback() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed top-0 left-0 right-0 z-50 h-0.5 overflow-hidden"
    >
      <div className="h-full w-full bg-gradient-to-r from-teal-400 via-purple-500 to-emerald-400 animate-pulse" />
    </div>
  );
}

function getSafeNextPath(nextParam: string | string[] | undefined): string {
  const raw = Array.isArray(nextParam) ? nextParam[0] : nextParam;
  if (
    typeof raw === "string" &&
    raw.startsWith("/") &&
    !raw.startsWith("//") &&
    !raw.startsWith("/onboarding")
  ) {
    return raw;
  }
  return "/studio";
}

async function OnboardingGate({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const params = await searchParams;
  const nextPath = getSafeNextPath(params.next);
  let alreadyCompleted = false;

  try {
    const session = await auth().catch(() => null);
    if (session?.user?.supabaseAccessToken && session?.user?.supabaseUserId) {
      const status = await getMyIdealyOnboardingStatus({
        contextOverride: {
          accessToken: session.user.supabaseAccessToken,
          userId: session.user.supabaseUserId,
        },
        request: new Request("https://idealy.internal/onboarding"),
      });
      alreadyCompleted = status.onboardingCompleted === true;
    }
  } catch {
    // Non-blocking: let the client check verify Firebase-first sessions cleanly.
  }

  if (alreadyCompleted) {
    redirect(nextPath);
  }

  return <OnboardingFlow />;
}

export default function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  return (
    <Suspense fallback={<OnboardingFallback />}>
      <OnboardingGate searchParams={searchParams} />
    </Suspense>
  );
}

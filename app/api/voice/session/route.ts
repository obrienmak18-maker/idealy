import { NextResponse } from "next/server";
import { getSafeSession } from "@/lib/auth/session-token";
import { getMyIdealyOnboardingStatus } from "@/lib/idealy/backend-adapter";
import type { IdealyWay } from "@/lib/idealy/product-contract";
import { checkIpRateLimit } from "@/lib/ratelimit";

const LIVE_MODEL = "gemini-3.8-live";
const LIVE_SESSION_TOKEN_TTL_MS = 15 * 60 * 1000;
const LIVE_WEBSOCKET_BASE =
  "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained";

export async function GET(request: Request) {
  const session = await getSafeSession(request).catch(() => null);
  if (!session?.user) {
    return NextResponse.json(
      {
        configured: false,
        error: "Please sign in to Idealy to open a Live voice session.",
      },
      { headers: { "Cache-Control": "no-store" }, status: 401 }
    );
  }

  const { searchParams } = new URL(request.url);
  const requestedLang = (
    searchParams.get("lang") ||
    request.headers.get("x-idealy-lang") ||
    "en"
  ).toLowerCase();

  try {
    await checkIpRateLimit(session.user.id, {
      keyPrefix: "ip-rate-limit:idealy-live-session:user",
      maxRequests: 8,
      windowSeconds: 10 * 60,
    });
  } catch {
    const message = requestedLang.startsWith("fr")
      ? "Trop de sessions vocales Live. Attendez un peu avant de vous reconnecter."
      : requestedLang.startsWith("es")
        ? "Demasiadas sesiones de voz Live. Espera antes de volver a conectarte."
        : "Too many Live voice sessions. Please wait before reconnecting.";
    return NextResponse.json(
      { configured: false, error: message },
      {
        headers: {
          "Cache-Control": "no-store",
          "Retry-After": String(10 * 60),
        },
        status: 429,
      }
    );
  }

  let profile: Awaited<ReturnType<typeof getMyIdealyOnboardingStatus>>;
  try {
    profile = await getMyIdealyOnboardingStatus({ request });
  } catch (error) {
    console.error(
      "[Live Voice] Could not load the user's Idealy profile.",
      error
    );
    return NextResponse.json(
      {
        configured: false,
        error: "Unable to load your Idealy profile. Please retry in a moment.",
      },
      { headers: { "Cache-Control": "no-store" }, status: 503 }
    );
  }

  const activeWay = profile.way;
  if (!activeWay) {
    return NextResponse.json(
      {
        configured: false,
        error:
          "Choose a Way in your Idealy profile before starting Live voice.",
      },
      { headers: { "Cache-Control": "no-store" }, status: 409 }
    );
  }

  const requestedVoice = (
    searchParams.get("voice") ||
    request.headers.get("x-idealy-voice") ||
    ""
  ).trim();

  const WAY_VOICE_MAP: Record<IdealyWay, string> = {
    hunter: "Fenrir",
    mage: "Kore",
    ninja: "Puck",
    professional: "Charon",
  };
  const ALLOWED_VOICES = new Set([
    "Puck",
    "Kore",
    "Fenrir",
    "Charon",
    "Aoede",
    "Leda",
    "Orus",
    "Zephyr",
  ]);

  const matchedCustomVoice = Array.from(ALLOWED_VOICES).find(
    (voice) => voice.toLowerCase() === requestedVoice.toLowerCase()
  );
  const voiceName = matchedCustomVoice ?? WAY_VOICE_MAP[activeWay];

  const apiKey =
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim();

  if (!apiKey) {
    return NextResponse.json(
      {
        configured: false,
        error: "The Live voice service is not configured on the server.",
      },
      { headers: { "Cache-Control": "no-store" }, status: 503 }
    );
  }

  // A short-lived, single-use token keeps the long-lived Gemini API key
  // on the server. The model is constrained server-side to prevent clients
  // from using this token with a different model.
  const now = Date.now();
  const tokenResponse = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/auth_tokens",
    {
      body: JSON.stringify({
        bidiGenerateContentSetup: {
          model: `models/${LIVE_MODEL}`,
        },
        expireTime: new Date(now + LIVE_SESSION_TOKEN_TTL_MS).toISOString(),
        fieldMask: "model",
        newSessionExpireTime: new Date(now + 60 * 1000).toISOString(),
        uses: 1,
      }),
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      method: "POST",
      signal: AbortSignal.timeout(10_000),
    }
  ).catch(() => null);

  if (!tokenResponse?.ok) {
    const detail = (await tokenResponse?.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;
    console.error(
      "[Live Voice] Could not provision an ephemeral Gemini token.",
      {
        message: detail?.error?.message ?? "token provisioning failed",
        status: tokenResponse?.status ?? 503,
      }
    );
    return NextResponse.json(
      {
        configured: false,
        error:
          "Unable to prepare a Live voice session. Please retry in a moment.",
      },
      { headers: { "Cache-Control": "no-store" }, status: 503 }
    );
  }

  const tokenPayload = (await tokenResponse.json().catch(() => null)) as {
    name?: unknown;
  } | null;
  const ephemeralToken =
    typeof tokenPayload?.name === "string" ? tokenPayload.name : null;

  if (!ephemeralToken) {
    console.error("[Live Voice] Gemini returned no ephemeral token name.");
    return NextResponse.json(
      {
        configured: false,
        error: "Gemini did not provide a usable voice session token.",
      },
      { headers: { "Cache-Control": "no-store" }, status: 503 }
    );
  }

  const langPrompt = requestedLang.startsWith("fr")
    ? "Réponds naturellement en français, avec des phrases claires et vivantes."
    : requestedLang.startsWith("es")
      ? "Responde naturalmente en español, con frases claras y dinámicas."
      : "Respond naturally in English with clear, concise phrasing.";
  const languageCode = requestedLang.startsWith("fr")
    ? "fr-FR"
    : requestedLang.startsWith("es")
      ? "es-ES"
      : "en-US";

  const systemInstruction = `You are Idealy's real-time voice studio companion running in the ${activeWay} Way. ${langPrompt} Help the user brainstorm architectures, fix UI issues, and steer live product builds without reading raw JSON or long code blocks aloud.`;

  const wsUrl = new URL(LIVE_WEBSOCKET_BASE);
  wsUrl.searchParams.set("access_token", ephemeralToken);

  return NextResponse.json(
    {
      configured: true,
      language: requestedLang,
      languageCode,
      model: LIVE_MODEL,
      sampleRate: 16_000,
      systemInstruction,
      voiceName,
      way: activeWay,
      wsUrl: wsUrl.toString(),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

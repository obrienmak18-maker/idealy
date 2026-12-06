import { getSafeToken } from "@/lib/auth/session-token";
import { ChatbotError } from "@/lib/errors";
import { checkIpRateLimit } from "@/lib/ratelimit";

export const maxDuration = 30;

const MAX_AUDIO_BYTES = 10 * 1024 * 1024;
const MAX_MULTIPART_BYTES = MAX_AUDIO_BYTES + 128 * 1024;
const ALLOWED_TYPES = [
  "audio/webm",
  "audio/ogg",
  "audio/mp4",
  "audio/mpeg",
  "audio/wav",
  "audio/x-wav",
  "audio/m4a",
];

function json(
  body: Record<string, unknown>,
  status = 200,
  extraHeaders?: Record<string, string>
) {
  return Response.json(body, {
    headers: { "Cache-Control": "no-store", ...extraHeaders },
    status,
  });
}

function requestIp(request: Request) {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip") ??
    undefined
  );
}

type UploadedAudio = Blob & { name: string };

function isUploadedAudio(value: unknown): value is UploadedAudio {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<UploadedAudio>;
  return (
    typeof candidate.name === "string" &&
    typeof candidate.size === "number" &&
    typeof candidate.type === "string" &&
    typeof candidate.arrayBuffer === "function"
  );
}

function getConfiguredTranscriptionKeys() {
  const groqKey = process.env.GROQ_API_KEY?.trim() || "";
  const geminiKey =
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() ||
    "";
  const openaiKey = process.env.OPENAI_API_KEY?.trim() || "";
  return { geminiKey, groqKey, openaiKey };
}

async function transcribeWithOpenAICompatible({
  apiKey,
  audio,
  endpoint,
  model,
  providerName,
}: {
  apiKey: string;
  audio: UploadedAudio;
  endpoint: string;
  model: string;
  providerName: "groq" | "openai";
}): Promise<{ timedOut?: boolean; text?: string; provider?: string }> {
  const upstream = new FormData();
  upstream.append("file", audio, audio.name || "dictation.webm");
  upstream.append("model", model);

  let response: Response | null = null;
  try {
    response = await fetch(endpoint, {
      body: upstream,
      headers: { Authorization: `Bearer ${apiKey}` },
      method: "POST",
      signal: AbortSignal.timeout(25_000),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") {
      return { timedOut: true };
    }
    return {};
  }
  if (!response?.ok) return {};

  const data = (await response.json().catch(() => null)) as {
    text?: string;
  } | null;
  const text = data?.text?.trim() ?? "";
  return text ? { provider: providerName, text } : {};
}

async function transcribeWithGemini({
  apiKey,
  audio,
  baseType,
}: {
  apiKey: string;
  audio: UploadedAudio;
  baseType: string;
}): Promise<{ timedOut?: boolean; text?: string; provider?: string }> {
  const bytes = new Uint8Array(await audio.arrayBuffer());
  const base64Audio = Buffer.from(bytes).toString("base64");
  const normalizedMime =
    baseType === "audio/x-wav"
      ? "audio/wav"
      : baseType === "audio/m4a"
        ? "audio/mp4"
        : baseType || "audio/webm";
  const model =
    process.env.GEMINI_TRANSCRIBE_MODEL?.trim() || "gemini-2.5-flash";

  let response: Response | null = null;
  try {
    response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: "Transcribe the exact spoken words in this audio accurately in its original language. Return only the transcript plain text without quotes, labels, or commentary.",
                },
                {
                  inlineData: {
                    mimeType: normalizedMime,
                    data: base64Audio,
                  },
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0,
          },
        }),
        signal: AbortSignal.timeout(25_000),
      }
    );
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") {
      return { timedOut: true };
    }
    return {};
  }

  if (!response?.ok) return {};

  const payload = (await response.json().catch(() => null)) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{ text?: string }>;
      };
    }>;
  } | null;
  const text =
    payload?.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? "")
      .join(" ")
      .trim() ?? "";
  return text ? { provider: "gemini", text } : {};
}

/** Sonde : la transcription est-elle disponible pour cette session ? */
export async function GET(request: Request) {
  const token = await getSafeToken(request);
  if (!token) return json({ available: false }, 401);
  const { groqKey, geminiKey, openaiKey } = getConfiguredTranscriptionKeys();
  return groqKey || geminiKey || openaiKey
    ? json({ available: true })
    : json({ available: false }, 503);
}

/**
 * Server dictation transcription with ordered provider cascade:
 * 1) Groq Whisper (whisper-large-v3-turbo) — fastest low-latency speech-to-text
 * 2) Gemini Audio — multilingual fallback
 * 3) OpenAI transcription — tertiary fallback
 */
export async function POST(request: Request) {
  const token = await getSafeToken(request);
  if (!token) {
    return json({ error: "Une session Idealy authentifiée est requise." }, 401);
  }

  const { groqKey, geminiKey, openaiKey } = getConfiguredTranscriptionKeys();
  if (!groqKey && !geminiKey && !openaiKey) {
    return json({ error: "La transcription n’est pas configurée." }, 503);
  }

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_MULTIPART_BYTES) {
    return json({ error: "Enregistrement trop volumineux." }, 413);
  }

  try {
    await checkIpRateLimit(requestIp(request), {
      keyPrefix: "ip-rate-limit:idealy-transcribe",
      maxRequests: 60,
      windowSeconds: 60 * 60,
    });
  } catch (error) {
    if (error instanceof ChatbotError) {
      return json(
        { error: "Trop de demandes de transcription. Réessayez plus tard." },
        429
      );
    }
    return json(
      { error: "La transcription est temporairement indisponible." },
      503
    );
  }

  const form = await request.formData().catch(() => null);
  const audio = form?.get("audio");
  if (!isUploadedAudio(audio) || audio.size === 0) {
    return json({ error: "Aucun enregistrement reçu." }, 400);
  }
  if (audio.size > MAX_AUDIO_BYTES) {
    return json({ error: "Enregistrement trop long." }, 413);
  }
  const baseType = audio.type.split(";")[0]?.trim().toLowerCase() ?? "";
  if (!ALLOWED_TYPES.includes(baseType)) {
    return json({ error: "Format audio non pris en charge." }, 415);
  }

  let sawTimeout = false;

  if (groqKey) {
    const groqResult = await transcribeWithOpenAICompatible({
      apiKey: groqKey,
      audio,
      endpoint: "https://api.groq.com/openai/v1/audio/transcriptions",
      model:
        process.env.GROQ_TRANSCRIBE_MODEL?.trim() || "whisper-large-v3-turbo",
      providerName: "groq",
    });
    if (groqResult.text) {
      return json({ text: groqResult.text }, 200, {
        "X-Idealy-Transcribe-Provider": "groq",
      });
    }
    if (groqResult.timedOut) sawTimeout = true;
  }

  if (geminiKey) {
    const geminiResult = await transcribeWithGemini({
      apiKey: geminiKey,
      audio,
      baseType,
    });
    if (geminiResult.text) {
      return json({ text: geminiResult.text }, 200, {
        "X-Idealy-Transcribe-Provider": "gemini",
      });
    }
    if (geminiResult.timedOut) sawTimeout = true;
  }

  if (openaiKey) {
    const openaiResult = await transcribeWithOpenAICompatible({
      apiKey: openaiKey,
      audio,
      endpoint: "https://api.openai.com/v1/audio/transcriptions",
      model: process.env.OPENAI_TRANSCRIBE_MODEL?.trim() || "gpt-transcribe",
      providerName: "openai",
    });
    if (openaiResult.text) {
      return json({ text: openaiResult.text }, 200, {
        "X-Idealy-Transcribe-Provider": "openai",
      });
    }
    if (openaiResult.timedOut) sawTimeout = true;
  }

  if (sawTimeout) {
    return json(
      { error: "La transcription a dépassé le délai autorisé." },
      504
    );
  }
  return json({ error: "La transcription a échoué." }, 502);
}

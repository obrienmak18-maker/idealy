import { getSafeToken } from "@/lib/auth/session-token";
import { ChatbotError } from "@/lib/errors";
import { checkIpRateLimit } from "@/lib/ratelimit";

export const maxDuration = 30;

const MAX_AUDIO_BYTES = 10 * 1024 * 1024;
const MAX_MULTIPART_BYTES = MAX_AUDIO_BYTES + 128 * 1024;
const ALLOWED_TYPES = ["audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/wav", "audio/x-wav", "audio/m4a"];

function json(body: Record<string, unknown>, status = 200) {
  return Response.json(body, { headers: { "Cache-Control": "no-store" }, status });
}

function requestIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    ?? request.headers.get("x-real-ip")
    ?? undefined;
}

type UploadedAudio = Blob & { name: string };

function isUploadedAudio(value: unknown): value is UploadedAudio {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<UploadedAudio>;
  return typeof candidate.name === "string"
    && typeof candidate.size === "number"
    && typeof candidate.type === "string"
    && typeof candidate.arrayBuffer === "function";
}

/** Sonde : la transcription est-elle disponible pour cette session ? */
export async function GET(request: Request) {
  const token = await getSafeToken(request);
  if (!token) return json({ available: false }, 401);
  return process.env.OPENAI_API_KEY?.trim() ? json({ available: true }) : json({ available: false }, 503);
}

/**
 * Dictation transcription via the current OpenAI file-transcription model.
 * Si la clé n'est pas disponible côté serveur, répond 503 : l'interface retombe alors
 * sur la dictée du navigateur.
 */
export async function POST(request: Request) {
  const token = await getSafeToken(request);
  if (!token) return json({ error: "Une session Idealy authentifiée est requise." }, 401);

  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return json({ error: "La transcription n’est pas configurée." }, 503);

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
      return json({ error: "Trop de demandes de transcription. Réessayez plus tard." }, 429);
    }
    return json({ error: "La transcription est temporairement indisponible." }, 503);
  }

  const form = await request.formData().catch(() => null);
  const audio = form?.get("audio");
  if (!isUploadedAudio(audio) || audio.size === 0) return json({ error: "Aucun enregistrement reçu." }, 400);
  if (audio.size > MAX_AUDIO_BYTES) return json({ error: "Enregistrement trop long." }, 413);
  const baseType = audio.type.split(";")[0]?.trim().toLowerCase() ?? "";
  if (!ALLOWED_TYPES.includes(baseType)) return json({ error: "Format audio non pris en charge." }, 415);

  const upstream = new FormData();
  upstream.append("file", audio, audio.name || "dictation.webm");
  upstream.append(
    "model",
    process.env.OPENAI_TRANSCRIBE_MODEL?.trim() || "gpt-transcribe"
  );
  // The file model detects the spoken language. Do not force the UI locale
  // onto dictation, which may be in another language.

  let response: Response | null = null;
  try {
    response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      body: upstream,
      headers: { Authorization: `Bearer ${apiKey}` },
      method: "POST",
      signal: AbortSignal.timeout(25_000),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") {
      return json({ error: "La transcription a dépassé le délai autorisé." }, 504);
    }
  }
  if (!response?.ok) return json({ error: "La transcription a échoué." }, 502);

  const data = (await response.json().catch(() => null)) as { text?: string } | null;
  return json({ text: typeof data?.text === "string" ? data.text.trim() : "" });
}

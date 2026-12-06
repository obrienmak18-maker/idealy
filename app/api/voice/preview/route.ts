import { NextResponse } from "next/server";
import { getSafeSession } from "@/lib/auth/session-token";
import { checkIpRateLimit } from "@/lib/ratelimit";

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

const DEFAULT_TTS_MODELS = [
  "gemini-2.5-flash-preview-tts",
  "gemini-2.5-flash-tts",
];

function pcm16ToWav(
  pcmBytes: Uint8Array,
  sampleRate = 24_000,
  channels = 1
): Uint8Array {
  const byteLength = pcmBytes.byteLength;
  const wav = new Uint8Array(44 + byteLength);
  const view = new DataView(wav.buffer);

  const writeAscii = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) {
      wav[offset + i] = value.charCodeAt(i);
    }
  };

  writeAscii(0, "RIFF");
  view.setUint32(4, 36 + byteLength, true);
  writeAscii(8, "WAVE");
  writeAscii(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // AudioFormat = PCM
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true); // BitsPerSample
  writeAscii(36, "data");
  view.setUint32(40, byteLength, true);
  wav.set(pcmBytes, 44);
  return wav;
}

function defaultPreviewText(
  voiceName: string,
  lang: string,
  wayLabel: string
): string {
  const safeWay = wayLabel.trim() || "Idealy Studio";
  if (lang.startsWith("fr")) {
    return `Bonjour ! Je suis la voix ${voiceName}, calibrée pour ${safeWay} sur Idealy.`;
  }
  if (lang.startsWith("es")) {
    return `¡Hola! Soy la voz ${voiceName}, lista para acompañarte en ${safeWay} con Idealy.`;
  }
  return `Hello! I am ${voiceName}, calibrated for ${safeWay} in Idealy Studio.`;
}

async function synthesizeWithGemini({
  apiKey,
  text,
  voiceName,
}: {
  apiKey: string;
  text: string;
  voiceName: string;
}): Promise<{ bytes: Uint8Array; mimeType: string } | null> {
  const configuredModel = process.env.GEMINI_TTS_MODEL?.trim();
  const candidates = configuredModel
    ? [
        configuredModel,
        ...DEFAULT_TTS_MODELS.filter((m) => m !== configuredModel),
      ]
    : DEFAULT_TTS_MODELS;

  for (const model of candidates) {
    const response = await fetch(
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
              parts: [{ text }],
            },
          ],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName,
                },
              },
            },
          },
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      }
    ).catch(() => null);

    if (!response?.ok) {
      continue;
    }

    const payload = (await response.json().catch(() => null)) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{
            inlineData?: { data?: string; mimeType?: string };
          }>;
        };
      }>;
    } | null;

    const inlineData = payload?.candidates?.[0]?.content?.parts?.find(
      (part) => part.inlineData?.data
    )?.inlineData;

    if (!inlineData?.data) {
      continue;
    }

    const rawBytes = Uint8Array.from(Buffer.from(inlineData.data, "base64"));
    const mimeType = (
      inlineData.mimeType || "audio/L16;rate=24000"
    ).toLowerCase();

    if (
      mimeType.includes("wav") ||
      mimeType.includes("mp3") ||
      mimeType.includes("mpeg") ||
      mimeType.includes("ogg")
    ) {
      return { bytes: rawBytes, mimeType: mimeType.split(";")[0] };
    }

    const rateMatch = mimeType.match(/rate=(\d+)/);
    const sampleRate = rateMatch
      ? Number.parseInt(rateMatch[1], 10) || 24_000
      : 24_000;
    return {
      bytes: pcm16ToWav(rawBytes, sampleRate, 1),
      mimeType: "audio/wav",
    };
  }

  return null;
}

export async function POST(request: Request) {
  const session = await getSafeSession(request).catch(() => null);
  if (!session?.user) {
    return NextResponse.json(
      { error: "Authentication required for Google voice preview." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    await checkIpRateLimit(session.user.id, {
      keyPrefix: "ip-rate-limit:idealy-voice-preview:user",
      maxRequests: 40,
      windowSeconds: 10 * 60,
    });
  } catch {
    return NextResponse.json(
      { error: "Too many voice preview requests. Please wait a moment." },
      { status: 429, headers: { "Cache-Control": "no-store" } }
    );
  }

  const apiKey =
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim();

  if (!apiKey) {
    return NextResponse.json(
      { error: "Google Gemini voice preview is not configured on the server." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  const body = (await request.json().catch(() => null)) as {
    lang?: string;
    text?: string;
    voice?: string;
    wayLabel?: string;
  } | null;

  const requestedVoice = (body?.voice || "Charon").trim();
  const voiceName =
    Array.from(ALLOWED_VOICES).find(
      (entry) => entry.toLowerCase() === requestedVoice.toLowerCase()
    ) ?? "Charon";
  const lang = (body?.lang || "fr").toLowerCase();
  const wayLabel = (body?.wayLabel || "Idealy Studio").trim();
  const spokenText = (
    body?.text || defaultPreviewText(voiceName, lang, wayLabel)
  )
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 750);

  if (!spokenText) {
    return NextResponse.json(
      { error: "Text is required for voice synthesis." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const audio = await synthesizeWithGemini({
    apiKey,
    text: spokenText,
    voiceName,
  });

  if (!audio) {
    return NextResponse.json(
      { error: "Unable to synthesize real Google voice audio right now." },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }

  const bodyBytes = new Uint8Array(audio.bytes.byteLength);
  bodyBytes.set(audio.bytes);

  return new Response(bodyBytes.buffer, {
    status: 200,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": audio.mimeType,
      "X-Idealy-Voice": voiceName,
    },
  });
}

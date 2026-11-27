import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { File as UndiciFile, FormData as UndiciFormData, Request as UndiciRequest } from "undici";
import { ChatbotError } from "@/lib/errors";

const { mockGetSafeToken, mockCheckIpRateLimit, mockFetch } = vi.hoisted(() => ({
  mockGetSafeToken: vi.fn(),
  mockCheckIpRateLimit: vi.fn(),
  mockFetch: vi.fn(),
}));

vi.mock("@/lib/auth/session-token", () => ({ getSafeToken: mockGetSafeToken }));
vi.mock("@/lib/ratelimit", () => ({ checkIpRateLimit: mockCheckIpRateLimit }));

import { GET, POST } from "../../../app/api/idealy/transcribe/route";

const originalApiKey = process.env.OPENAI_API_KEY;
const originalModel = process.env.OPENAI_TRANSCRIBE_MODEL;

function requestWithAudio(file: { bytes: Uint8Array; name: string; type: string }, extraHeaders: HeadersInit = {}) {
  const body = new UndiciFormData();
  body.append("audio", new UndiciFile([file.bytes], file.name, { type: file.type }));
  return new UndiciRequest("http://localhost/api/idealy/transcribe", {
    body,
    headers: extraHeaders,
    method: "POST",
  }) as unknown as Request;
}

describe("Idealy transcription route", () => {
  beforeEach(() => {
    mockGetSafeToken.mockReset().mockResolvedValue({ id: "user-1" });
    mockCheckIpRateLimit.mockReset().mockResolvedValue(undefined);
    mockFetch.mockReset();
    vi.stubGlobal("fetch", mockFetch);
    vi.stubGlobal("FormData", UndiciFormData);
    process.env.OPENAI_API_KEY = "test-only-key";
    delete process.env.OPENAI_TRANSCRIBE_MODEL;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    if (originalApiKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = originalApiKey;
    if (originalModel === undefined) delete process.env.OPENAI_TRANSCRIBE_MODEL;
    else process.env.OPENAI_TRANSCRIBE_MODEL = originalModel;
  });

  it("requires a trusted session before exposing provider availability", async () => {
    mockGetSafeToken.mockResolvedValueOnce(null);

    const response = await GET(new Request("http://localhost/api/idealy/transcribe"));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ available: false });
  });

  it("rejects missing and unsupported audio before contacting the provider", async () => {
    const empty = new Request("http://localhost/api/idealy/transcribe", { method: "POST" });
    expect((await POST(empty)).status).toBe(400);

    const unsupported = requestWithAudio({ bytes: new TextEncoder().encode("not audio"), name: "note.txt", type: "text/plain" });
    expect((await POST(unsupported)).status).toBe(415);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("sends authenticated, bounded audio to the current file-transcription model", async () => {
    mockFetch.mockResolvedValueOnce(Response.json({ text: "Bonjour, Idealy." }));
    const request = requestWithAudio({ bytes: new Uint8Array(1200), name: "voice.webm", type: "audio/webm" });

    const response = await POST(request);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ text: "Bonjour, Idealy." });
    expect(mockCheckIpRateLimit).toHaveBeenCalledWith(undefined, expect.objectContaining({
      keyPrefix: "ip-rate-limit:idealy-transcribe",
      maxRequests: 60,
    }));
    const [url, options] = mockFetch.mock.calls[0];
    expect(url).toBe("https://api.openai.com/v1/audio/transcriptions");
    expect(options.headers.Authorization).toBe("Bearer test-only-key");
    expect(options.body.get("model")).toBe("gpt-transcribe");
    expect(options.body.get("file").name).toBe("voice.webm");
  });

  it("stops oversized uploads and provider timeouts with explicit HTTP statuses", async () => {
    const oversized = requestWithAudio(
      { bytes: new Uint8Array(1200), name: "long.webm", type: "audio/webm" },
      { "content-length": String(11 * 1024 * 1024) }
    );
    expect((await POST(oversized)).status).toBe(413);
    expect(mockFetch).not.toHaveBeenCalled();

    mockFetch.mockRejectedValueOnce(new DOMException("Timed out", "TimeoutError"));
    const timeoutRequest = requestWithAudio({ bytes: new Uint8Array(1200), name: "voice.webm", type: "audio/webm" });
    expect((await POST(timeoutRequest)).status).toBe(504);
  });

  it("returns 429 when the shared limiter rejects transcription", async () => {
    mockCheckIpRateLimit.mockRejectedValueOnce(new ChatbotError("rate_limit:chat"));
    const response = await POST(
      requestWithAudio({ bytes: new Uint8Array(1200), name: "voice.webm", type: "audio/webm" })
    );

    expect(response.status).toBe(429);
    expect(mockFetch).not.toHaveBeenCalled();
  });
});

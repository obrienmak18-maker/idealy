import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { LiveAudioClient } from "../lib/ai/live-audio-client";

type FakeProcessor = {
  connect: () => void;
  disconnect: () => void;
  onaudioprocess: ((event: AudioProcessingEvent) => void) | null;
};

class FakeWebSocket {
  static readonly OPEN = 1;
  static readonly CLOSING = 2;

  readyState = FakeWebSocket.OPEN;
  onopen: (() => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  readonly messages: string[] = [];
  closed = false;

  constructor(_url: string) {
    latestSocket = this;
  }

  send(message: string) {
    this.messages.push(message);
  }

  close() {
    this.closed = true;
    this.readyState = 3;
    this.onclose?.();
  }
}

class FakeAudioContext {
  static latest: FakeAudioContext | null = null;
  readonly sampleRate = 48_000;
  readonly destination = {};
  currentTime = 0;
  processor: FakeProcessor | null = null;
  closed = false;

  constructor() {
    FakeAudioContext.latest = this;
  }

  async resume() {}

  async close() {
    this.closed = true;
  }

  createMediaStreamSource() {
    return { connect() {}, disconnect() {} };
  }

  createScriptProcessor(): FakeProcessor {
    this.processor = {
      connect() {},
      disconnect() {},
      onaudioprocess: null,
    };
    return this.processor;
  }

  createGain() {
    return { connect() {}, disconnect() {}, gain: { value: 1 } };
  }
}

let latestSocket: FakeWebSocket | null = null;
let requestedSessionHeaders: Headers | null = null;

function waitForNextTask() {
  return new Promise<void>((resolve) => setTimeout(resolve, 0));
}

function audioFrame(value: number): AudioProcessingEvent {
  const samples = new Float32Array(4800).fill(value);
  return {
    inputBuffer: {
      getChannelData: () => samples,
    },
  } as unknown as AudioProcessingEvent;
}

function countAudioStreamEnds(socket: FakeWebSocket) {
  return socket.messages.filter((message) => {
    const parsed = JSON.parse(message) as {
      realtimeInput?: { audioStreamEnd?: boolean };
    };
    return parsed.realtimeInput?.audioStreamEnd === true;
  }).length;
}

function readAudioMessages(socket: FakeWebSocket) {
  return socket.messages.flatMap((message) => {
    const parsed = JSON.parse(message) as {
      realtimeInput?: { audio?: { data?: string; mimeType?: string } };
    };
    return parsed.realtimeInput?.audio ? [parsed.realtimeInput.audio] : [];
  });
}

async function main() {
  const sessionRoute = await readFile("app/api/voice/session/route.ts", "utf8");
  assert.match(sessionRoute, /if \(!session\?\.user\)/);
  assert.match(sessionRoute, /checkIpRateLimit\(session\.user\.id/);
  assert.match(sessionRoute, /maxRequests: 8/);
  assert.match(sessionRoute, /windowSeconds: 10 \* 60/);
  assert.match(sessionRoute, /status: 429/);
  assert.match(sessionRoute, /LIVE_SESSION_TOKEN_TTL_MS = 15 \* 60 \* 1000/);

  const microphoneTrack = { stopped: false };
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      AudioContext: FakeAudioContext,
      clearTimeout,
      setTimeout,
    },
  });
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      mediaDevices: {
        getUserMedia: async () => ({
          getTracks: () => [
            {
              stop: () => {
                microphoneTrack.stopped = true;
              },
            },
          ],
        }),
      },
    },
  });
  Object.defineProperty(globalThis, "WebSocket", {
    configurable: true,
    value: FakeWebSocket,
  });
  globalThis.fetch = async (_input, init) => {
    requestedSessionHeaders = new Headers(init?.headers);
    return new Response(
      JSON.stringify({
        configured: true,
        model: "gemini-3.8-live",
        systemInstruction: "Test only",
        voiceName: "Puck",
        wsUrl: "wss://example.invalid/live",
      }),
      { headers: { "Content-Type": "application/json" }, status: 200 }
    );
  };

  const client = new LiveAudioClient();
  const connected = client.connect("en-US", {
    Authorization: "Bearer test-firebase-id-token",
  });
  await waitForNextTask();
  assert.equal(
    requestedSessionHeaders?.get("authorization"),
    "Bearer test-firebase-id-token",
    "the Live session request must forward the Firebase identity used by Sidealy"
  );

  const socket = latestSocket;
  assert(socket, "the WebSocket session should be created");
  socket.onopen?.();
  const setup = JSON.parse(socket.messages[0]) as {
    setup?: {
      realtimeInputConfig?: {
        automaticActivityDetection?: { silenceDurationMs?: number };
      };
    };
  };
  assert.equal(
    setup.setup?.realtimeInputConfig?.automaticActivityDetection
      ?.silenceDurationMs,
    700,
    "the server VAD should tolerate natural pauses before a phrase ends"
  );
  socket.onmessage?.({
    data: JSON.stringify({ setupComplete: {} }),
  } as MessageEvent);
  await connected;
  await waitForNextTask();

  const context = FakeAudioContext.latest;
  assert(context, "the microphone should create an AudioContext");
  const { processor } = context;
  assert(processor?.onaudioprocess, "the microphone processor should start");

  const sendFrame = (value: number) => {
    context.currentTime += 0.1;
    processor.onaudioprocess?.(audioFrame(value));
  };

  sendFrame(0.05);
  const [firstAudio] = readAudioMessages(socket);
  assert.equal(
    firstAudio?.mimeType,
    "audio/pcm;rate=16000",
    "microphone audio should use Gemini's required PCM sample rate"
  );
  assert.equal(
    Uint8Array.from(atob(firstAudio?.data ?? ""), (char) => char.charCodeAt(0))
      .byteLength,
    1600 * Int16Array.BYTES_PER_ELEMENT,
    "48 kHz browser audio should be resampled to 16 kHz before sending"
  );
  for (let frame = 0; frame < 8; frame += 1) {
    sendFrame(0);
  }
  assert.equal(
    countAudioStreamEnds(socket),
    1,
    "one audioStreamEnd should close a spoken phrase after 700 ms of silence"
  );

  sendFrame(0.05);
  for (let frame = 0; frame < 8; frame += 1) {
    sendFrame(0);
  }
  assert.equal(
    countAudioStreamEnds(socket),
    2,
    "a resumed phrase should get a separate end-of-utterance signal"
  );

  sendFrame(0.05);
  client.setMute(true);
  assert.equal(
    countAudioStreamEnds(socket),
    3,
    "muting should flush a phrase that has not reached the silence threshold"
  );

  client.disconnect();
  assert(socket.closed, "disconnect should close the Live API WebSocket");
  assert(context.closed, "disconnect should release the AudioContext");
  assert(microphoneTrack.stopped, "disconnect should release the microphone");
  console.log("Gemini Live audio turn-boundary checks passed.");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});

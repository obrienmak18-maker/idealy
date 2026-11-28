import { describe, expect, it } from "vitest";
import {
  getLiveVoiceSessionErrorMessage,
  getVoiceForWay,
  WAY_VOICE_MAP,
} from "../services/liveAudioClient";
import {
  GEMINI_LIVE_VOICES,
  resolveEffectiveVoice,
} from "../services/liveVoices";

describe("Live Voice session authentication messaging", () => {
  it("asks for sign-in only when the browser has no Firebase bearer token", () => {
    expect(getLiveVoiceSessionErrorMessage({
      status: 401,
      hasBearerToken: false,
      language: "fr",
    })).toContain("Connectez-vous à Idealy");
  });

  it("does not tell a locally signed-in user to sign in again when the server rejects the token", () => {
    const message = getLiveVoiceSessionErrorMessage({
      status: 401,
      hasBearerToken: true,
      language: "fr",
    });
    expect(message).toContain("Le serveur n’a pas pu vérifier");
    expect(message).toContain("connexion locale peut rester active");
    expect(message).not.toContain("Reconnectez-vous");
  });

  it("localizes a server-side Live configuration failure", () => {
    expect(getLiveVoiceSessionErrorMessage({
      status: 503,
      hasBearerToken: true,
      language: "es",
    })).toContain("configuración de Gemini");
  });
});

describe("liveAudioClient Voice Mapping Contract", () => {
  it("maps each Voie to its official Gemini voice actor", () => {
    expect(WAY_VOICE_MAP.ninja).toBe("Puck");
    expect(WAY_VOICE_MAP.mage).toBe("Kore");
    expect(WAY_VOICE_MAP.hunter).toBe("Fenrir");
    expect(WAY_VOICE_MAP.professional).toBe("Charon");
  });

  it("getVoiceForWay correctly resolves voices case-insensitively", () => {
    expect(getVoiceForWay("ninja")).toBe("Puck");
    expect(getVoiceForWay("Ninja")).toBe("Puck");
    expect(getVoiceForWay("NINJA")).toBe("Puck");

    expect(getVoiceForWay("mage")).toBe("Kore");
    expect(getVoiceForWay("Mage")).toBe("Kore");

    expect(getVoiceForWay("hunter")).toBe("Fenrir");
    expect(getVoiceForWay("Hunter")).toBe("Fenrir");

    expect(getVoiceForWay("professional")).toBe("Charon");
    expect(getVoiceForWay("Professional")).toBe("Charon");
  });

  it("getVoiceForWay safely falls back to Puck for undefined, empty, or unknown ways", () => {
    expect(getVoiceForWay(null)).toBe("Puck");
    expect(getVoiceForWay(undefined)).toBe("Puck");
    expect(getVoiceForWay("")).toBe("Puck");
    expect(getVoiceForWay("unknown-way")).toBe("Puck");
  });

  it("resolveEffectiveVoice respects custom voice override and auto Way syncing", () => {
    expect(resolveEffectiveVoice("mage", "auto")).toBe("Kore");
    expect(resolveEffectiveVoice("hunter", "auto")).toBe("Fenrir");
    expect(resolveEffectiveVoice("mage", "Aoede")).toBe("Aoede");
    expect(GEMINI_LIVE_VOICES.length).toBeGreaterThanOrEqual(8);
  });
});

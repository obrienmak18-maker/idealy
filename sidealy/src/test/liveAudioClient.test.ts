import { describe, expect, it } from "vitest";
import { getVoiceForWay, WAY_VOICE_MAP } from "../services/liveAudioClient";
import {
  GEMINI_LIVE_VOICES,
  resolveEffectiveVoice,
} from "../services/liveVoices";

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

  it("does not invent a voice when the profile has no recognized Way", () => {
    expect(getVoiceForWay(null)).toBeNull();
    expect(getVoiceForWay(undefined)).toBeNull();
    expect(getVoiceForWay("")).toBeNull();
    expect(getVoiceForWay("unknown-way")).toBeNull();
    expect(resolveEffectiveVoice(null, "auto")).toBeNull();
  });

  it("resolveEffectiveVoice respects custom voice override and auto Way syncing", () => {
    expect(resolveEffectiveVoice("mage", "auto")).toBe("Kore");
    expect(resolveEffectiveVoice("hunter", "auto")).toBe("Fenrir");
    expect(resolveEffectiveVoice("mage", "Aoede")).toBe("Aoede");
    expect(GEMINI_LIVE_VOICES.length).toBeGreaterThanOrEqual(8);
  });
});

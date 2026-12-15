import { describe, expect, it } from "vitest";
import { canRecord, probeCapabilities, type CapabilityEnv } from "./capabilities";

const fn = () => undefined;
const full: CapabilityEnv = {
  navigator: {
    mediaDevices: {
      getDisplayMedia: fn,
      getSupportedConstraints: () => ({ suppressLocalAudioPlayback: true }),
    },
    storage: { getDirectory: fn },
  },
  MediaRecorder: fn,
  VideoEncoder: fn,
  VideoDecoder: fn,
  indexedDB: {},
  hasWebGL2: () => true,
};

describe("probeCapabilities", () => {
  it("reports everything available in a full browser", () => {
    const caps = probeCapabilities(full);
    expect(caps.every((c) => c.available)).toBe(true);
    expect(canRecord(caps)).toBe(true);
  });

  it("blocks recording without screen capture (phones)", () => {
    const caps = probeCapabilities({ ...full, navigator: { storage: { getDirectory: fn } } });
    expect(caps.find((c) => c.id === "display-capture")?.available).toBe(false);
    expect(canRecord(caps)).toBe(false);
  });

  it("records without the sound of the screen where the browser shares none (Firefox, Safari)", () => {
    const caps = probeCapabilities({
      ...full,
      navigator: {
        mediaDevices: { getDisplayMedia: fn, getSupportedConstraints: () => ({ width: true }) },
        storage: { getDirectory: fn },
      },
    });
    expect(caps.find((c) => c.id === "screen-audio")?.available).toBe(false);
    expect(canRecord(caps)).toBe(true);
  });

  it("still records without WebCodecs, which is optional", () => {
    const caps = probeCapabilities({ ...full, VideoEncoder: undefined });
    expect(caps.find((c) => c.id === "webcodecs")?.available).toBe(false);
    expect(canRecord(caps)).toBe(true);
  });
});

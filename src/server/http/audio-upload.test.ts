import { describe, expect, it } from "vitest";
import { checkAudioUpload, isUploadWithinLimit, MAX_AUDIO_UPLOAD_BYTES } from "./audio-upload";

describe("isUploadWithinLimit", () => {
  function upload(headers: Record<string, string>) {
    return new Request("http://echo.test", { method: "POST", headers });
  }

  it("accepts a body within the limit", () => {
    expect(isUploadWithinLimit(upload({ "content-length": "250000" }))).toBe(true);
  });

  it("refuses a body over the limit", () => {
    expect(isUploadWithinLimit(upload({ "content-length": String(MAX_AUDIO_UPLOAD_BYTES * 2) }))).toBe(false);
  });

  it("refuses a body with no declared length", () => {
    expect(isUploadWithinLimit(upload({}))).toBe(false);
  });
});

describe("checkAudioUpload", () => {
  it("accepts recorder mime types with codec parameters", () => {
    expect(checkAudioUpload({ type: "audio/webm;codecs=opus", size: 1000 })).toEqual({
      ok: true,
      contentType: "audio/webm",
      extension: "webm",
    });
    expect(checkAudioUpload({ type: "audio/mp4", size: 1000 })).toEqual({
      ok: true,
      contentType: "audio/mp4",
      extension: "m4a",
    });
  });

  it("rejects non-audio, empty and oversized files", () => {
    expect(checkAudioUpload({ type: "text/plain", size: 1000 })).toEqual({ ok: false, problem: "not_audio" });
    expect(checkAudioUpload({ type: "", size: 1000 })).toEqual({ ok: false, problem: "not_audio" });
    expect(checkAudioUpload({ type: "audio/webm", size: 0 })).toEqual({ ok: false, problem: "empty" });
    expect(checkAudioUpload({ type: "audio/webm", size: MAX_AUDIO_UPLOAD_BYTES + 1 })).toEqual({
      ok: false,
      problem: "too_large",
    });
  });
});

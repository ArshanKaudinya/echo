import { describe, expect, it, vi } from "vitest";
import { activeStorageKind, getAudioStorage } from "@/server/storage";

function stubS3Env(values: {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
}) {
  vi.stubEnv("S3_ENDPOINT", values.endpoint);
  vi.stubEnv("S3_REGION", values.region);
  vi.stubEnv("S3_BUCKET", values.bucket);
  vi.stubEnv("S3_ACCESS_KEY_ID", values.accessKeyId);
  vi.stubEnv("S3_SECRET_ACCESS_KEY", values.secretAccessKey);
}

describe("audio storage selection", () => {
  it("uses local storage without a warning when no S3 variable is set", () => {
    stubS3Env({ endpoint: "", region: "", bucket: "", accessKeyId: "", secretAccessKey: "" });

    expect(activeStorageKind()).toEqual({ kind: "local", warning: null });
    expect(getAudioStorage().kind).toBe("local");
  });

  it("uses S3 storage when all five S3 variables are set", () => {
    stubS3Env({
      endpoint: "https://account-id.r2.cloudflarestorage.com",
      region: "auto",
      bucket: "echo-audio",
      accessKeyId: "AKIA-EXAMPLE",
      secretAccessKey: "super-secret-value",
    });

    expect(activeStorageKind()).toEqual({ kind: "s3", warning: null });
    expect(getAudioStorage().kind).toBe("s3");
  });

  it("falls back to local storage and names the missing variables when S3 is partially set", () => {
    stubS3Env({
      endpoint: "https://account-id.r2.cloudflarestorage.com",
      region: "auto",
      bucket: "",
      accessKeyId: "AKIA-EXAMPLE",
      secretAccessKey: "   ",
    });

    const active = activeStorageKind();

    expect(active.kind).toBe("local");
    expect(active.warning).toBe(
      "S3 storage is partially configured (missing S3_BUCKET, S3_SECRET_ACCESS_KEY); using local storage instead.",
    );
    expect(getAudioStorage().kind).toBe("local");
  });

  it("never puts configured values in the partial-configuration warning", () => {
    stubS3Env({
      endpoint: "https://account-id.r2.cloudflarestorage.com",
      region: "auto",
      bucket: "echo-audio",
      accessKeyId: "AKIA-EXAMPLE",
      secretAccessKey: "",
    });

    const { warning } = activeStorageKind();

    expect(warning).not.toBeNull();
    expect(warning).not.toContain("account-id");
    expect(warning).not.toContain("auto");
    expect(warning).not.toContain("echo-audio");
    expect(warning).not.toContain("AKIA-EXAMPLE");
  });
});

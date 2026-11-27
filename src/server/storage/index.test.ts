import { beforeEach, describe, expect, it, vi } from "vitest";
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

function stubVercelEnv(values: { vercel: string; oidcToken: string; blobStoreId: string; blobReadWriteToken: string }) {
  vi.stubEnv("VERCEL", values.vercel);
  vi.stubEnv("VERCEL_OIDC_TOKEN", values.oidcToken);
  vi.stubEnv("BLOB_STORE_ID", values.blobStoreId);
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", values.blobReadWriteToken);
}

const noS3 = { endpoint: "", region: "", bucket: "", accessKeyId: "", secretAccessKey: "" };
const noVercel = { vercel: "", oidcToken: "", blobStoreId: "", blobReadWriteToken: "" };

describe("audio storage selection", () => {
  beforeEach(() => {
    stubVercelEnv(noVercel);
  });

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

  it("uses Vercel Blob when the deployment has OIDC and a connected store", () => {
    stubS3Env(noS3);
    stubVercelEnv({ vercel: "1", oidcToken: "oidc-token", blobStoreId: "store_abc123", blobReadWriteToken: "" });

    expect(activeStorageKind()).toEqual({ kind: "vercel_blob", warning: null });
    expect(getAudioStorage().kind).toBe("vercel_blob");
  });

  it("uses Vercel Blob outside Vercel when a read-write token is set", () => {
    stubS3Env(noS3);
    stubVercelEnv({ vercel: "", oidcToken: "", blobStoreId: "", blobReadWriteToken: "vercel_blob_rw_abc_secret" });

    expect(activeStorageKind()).toEqual({ kind: "vercel_blob", warning: null });
  });

  it("does not treat an OIDC token without a store id as Vercel Blob", () => {
    stubS3Env(noS3);
    stubVercelEnv({ vercel: "", oidcToken: "oidc-token", blobStoreId: "", blobReadWriteToken: "" });

    expect(activeStorageKind()).toEqual({ kind: "local", warning: null });
  });

  it("warns that local disk loses audio when running on Vercel without a Blob store", () => {
    stubS3Env(noS3);
    stubVercelEnv({ vercel: "1", oidcToken: "oidc-token", blobStoreId: "", blobReadWriteToken: "" });

    expect(activeStorageKind()).toEqual({
      kind: "local",
      warning:
        "Local disk does not persist on Vercel, so recorded audio would be lost. Connect a Vercel Blob store to the project.",
    });
  });

  it("prefers a complete S3 configuration over Vercel Blob", () => {
    stubS3Env({
      endpoint: "https://account-id.r2.cloudflarestorage.com",
      region: "auto",
      bucket: "echo-audio",
      accessKeyId: "AKIA-EXAMPLE",
      secretAccessKey: "super-secret-value",
    });
    stubVercelEnv({ vercel: "1", oidcToken: "oidc-token", blobStoreId: "store_abc123", blobReadWriteToken: "" });

    expect(activeStorageKind()).toEqual({ kind: "s3", warning: null });
  });

  it("falls back to Vercel Blob and says so when S3 is partially set", () => {
    stubS3Env({ endpoint: "https://account-id.r2.cloudflarestorage.com", region: "", bucket: "", accessKeyId: "", secretAccessKey: "" });
    stubVercelEnv({ vercel: "1", oidcToken: "oidc-token", blobStoreId: "store_abc123", blobReadWriteToken: "" });

    expect(activeStorageKind()).toEqual({
      kind: "vercel_blob",
      warning:
        "S3 storage is partially configured (missing S3_REGION, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY); using Vercel Blob storage instead.",
    });
  });
});

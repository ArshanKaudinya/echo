import { describe, expect, it, vi } from "vitest";
import type { ApiCall } from "@/app/call-api";
import { sendWhenOnline } from "./send-when-online";

const offline: ApiCall<string> = {
  ok: false,
  failure: { status: null, code: null, message: "Couldn't reach Echo. Check your connection and try again." },
};

function controls(overrides: { isWanted?: () => boolean } = {}) {
  return {
    wait: vi.fn(async () => {}),
    onQueued: vi.fn(),
    isWanted: overrides.isWanted ?? (() => true),
  };
}

describe("sendWhenOnline", () => {
  it("returns the first reply that reached Echo without queueing", async () => {
    const call = vi.fn(async (): Promise<ApiCall<string>> => ({ ok: true, data: "answer" }));
    const retry = controls();

    expect(await sendWhenOnline(call, retry)).toEqual({ ok: true, data: "answer" });
    expect(retry.onQueued).not.toHaveBeenCalled();
    expect(retry.wait).not.toHaveBeenCalled();
  });

  it("returns an error reply from Echo instead of retrying it", async () => {
    const rejected: ApiCall<string> = { ok: false, failure: { status: 502, code: "provider_error", message: "Try again." } };
    const call = vi.fn(async () => rejected);

    expect(await sendWhenOnline(call, controls())).toBe(rejected);
    expect(call).toHaveBeenCalledTimes(1);
  });

  it("queues once and retries with growing delays until Echo is reachable", async () => {
    const call = vi
      .fn<() => Promise<ApiCall<string>>>()
      .mockResolvedValueOnce(offline)
      .mockResolvedValueOnce(offline)
      .mockResolvedValueOnce(offline)
      .mockResolvedValueOnce({ ok: true, data: "answer" });
    const retry = controls();

    expect(await sendWhenOnline(call, retry)).toEqual({ ok: true, data: "answer" });
    expect(retry.onQueued).toHaveBeenCalledTimes(1);
    expect(retry.wait.mock.calls).toEqual([[1_000], [2_000], [4_000]]);
  });

  it("gives up without calling again once the call is no longer wanted", async () => {
    const call = vi.fn(async () => offline);

    expect(await sendWhenOnline(call, controls({ isWanted: () => false }))).toBeNull();
    expect(call).toHaveBeenCalledTimes(1);
  });
});

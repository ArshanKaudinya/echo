import { isOffline, type ApiCall } from "@/app/call-api";
import { retryDelayMs } from "@/app/_shared/retry";

export interface RetryControls {
  /** Waits before the next attempt; resolves early when the browser comes back online. */
  wait(ms: number): Promise<void>;
  /** Called once, the first time the call fails for want of a connection. */
  onQueued(): void;
  /** Checked after every wait; false abandons the call, e.g. after the conversation unmounts. */
  isWanted(): boolean;
}

/** Repeats a call while it can't reach Echo, backing off between attempts. Null when it was abandoned. */
export async function sendWhenOnline<T>(call: () => Promise<ApiCall<T>>, controls: RetryControls): Promise<ApiCall<T> | null> {
  for (let failedAttempts = 1; ; failedAttempts++) {
    const result = await call();
    if (result.ok || !isOffline(result.failure)) return result;
    if (failedAttempts === 1) controls.onQueued();
    await controls.wait(retryDelayMs(failedAttempts));
    if (!controls.isWanted()) return null;
  }
}

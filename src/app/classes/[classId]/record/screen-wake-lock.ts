/** Keeps the screen on where the browser supports it, re-acquiring after the tab returns. Returns a release function. */
export function holdScreenWakeLock(): () => void {
  if (!("wakeLock" in navigator)) return () => {};

  let sentinel: WakeLockSentinel | null = null;
  let released = false;

  async function acquire() {
    if (released || document.visibilityState !== "visible") return;
    sentinel = await navigator.wakeLock.request("screen").catch(() => null);
    if (released) void sentinel?.release().catch(() => undefined);
  }

  function reacquireWhenVisible() {
    if (document.visibilityState === "visible") void acquire();
  }

  void acquire();
  document.addEventListener("visibilitychange", reacquireWhenVisible);

  return () => {
    released = true;
    document.removeEventListener("visibilitychange", reacquireWhenVisible);
    void sentinel?.release().catch(() => undefined);
  };
}

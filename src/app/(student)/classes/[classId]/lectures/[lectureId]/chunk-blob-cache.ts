const MAX_OBJECT_URLS = 3;

type Download = { controller: AbortController; objectUrl: Promise<string | null> };

/**
 * Whole chunk files as object URLs, keyed by their network URL; at most a few, never dropping the kept ones.
 * A download whose chunk stops being kept is aborted, so dragging the seek bar across chunks fetches none of them.
 */
export function createChunkBlobCache() {
  const objectUrls = new Map<string, string>();
  const downloads = new Map<string, Download>();
  let kept = new Set<string>();

  function evictBeyondLimit() {
    for (const [audioUrl, objectUrl] of objectUrls) {
      if (objectUrls.size <= MAX_OBJECT_URLS) return;
      if (kept.has(audioUrl)) continue;
      URL.revokeObjectURL(objectUrl);
      objectUrls.delete(audioUrl);
    }
  }

  function abort(audioUrl: string) {
    downloads.get(audioUrl)?.controller.abort();
    downloads.delete(audioUrl);
  }

  async function download(audioUrl: string, signal: AbortSignal): Promise<string | null> {
    const response = await fetch(audioUrl, { signal }).catch(() => null);
    const blob = response?.ok ? await response.blob().catch(() => null) : null;
    if (signal.aborted) return null;
    downloads.delete(audioUrl);
    if (!blob) return null;
    const objectUrl = URL.createObjectURL(blob);
    objectUrls.set(audioUrl, objectUrl);
    evictBeyondLimit();
    return objectUrl;
  }

  return {
    get: (audioUrl: string): string | null => objectUrls.get(audioUrl) ?? null,
    /** Resolves to the object URL, or null when the download failed or was aborted and the network URL must play instead. */
    load: (audioUrl: string): Promise<string | null> => {
      const cached = objectUrls.get(audioUrl);
      if (cached) return Promise.resolve(cached);
      let pending = downloads.get(audioUrl);
      if (!pending) {
        const controller = new AbortController();
        pending = { controller, objectUrl: download(audioUrl, controller.signal) };
        downloads.set(audioUrl, pending);
      }
      return pending.objectUrl;
    },
    keep: (audioUrls: string[]) => {
      kept = new Set(audioUrls);
      for (const audioUrl of downloads.keys()) {
        if (!kept.has(audioUrl)) abort(audioUrl);
      }
      evictBeyondLimit();
    },
    /** Forgets a chunk's file and aborts its download, so the next load fetches it afresh. */
    evict: (audioUrl: string) => {
      abort(audioUrl);
      const objectUrl = objectUrls.get(audioUrl);
      if (!objectUrl) return;
      URL.revokeObjectURL(objectUrl);
      objectUrls.delete(audioUrl);
    },
    clear: () => {
      for (const audioUrl of downloads.keys()) abort(audioUrl);
      for (const objectUrl of objectUrls.values()) URL.revokeObjectURL(objectUrl);
      objectUrls.clear();
    },
  };
}

import { useEffect, useRef, useState } from "react";
import type { PendingChunk, PendingChunkStore } from "./pending-chunks";
import { sendChunk, uploadOutcomeOf } from "./send-chunk";
import { createUploadQueue, type ChunkUpload, type UploadQueue } from "./upload-queue";

/** Chunks an earlier visit recorded for one lecture but never sent. */
export type Resend = { lectureId: string; topic: string; total: number; uploads: readonly ChunkUpload[] };

function groupByLecture(chunks: readonly PendingChunk[]): Map<string, PendingChunk[]> {
  const byLecture = new Map<string, PendingChunk[]>();
  for (const chunk of chunks) byLecture.set(chunk.lectureId, [...(byLecture.get(chunk.lectureId) ?? []), chunk]);
  return byLecture;
}

/** On load, sends whatever this device kept for the class from an earlier visit, and reports how that goes. */
export function useResends(classId: string, pendingStore: PendingChunkStore | null) {
  const [resends, setResends] = useState<readonly Resend[]>([]);
  const queuesRef = useRef(new Map<string, UploadQueue<PendingChunk>>());

  useEffect(() => {
    if (!pendingStore) return;
    let cancelled = false;
    pendingStore.listForClass(classId).then(
      (pending) => {
        if (cancelled) return;
        for (const [lectureId, chunks] of groupByLecture(pending)) {
          const showUploads = (uploads: readonly ChunkUpload[]) =>
            setResends((previous) =>
              previous.map((resend) => (resend.lectureId === lectureId ? { ...resend, uploads } : resend)),
            );
          setResends((previous) => [...previous, { lectureId, topic: chunks[0]!.topic, total: chunks.length, uploads: [] }]);
          const queue = createUploadQueue({
            upload: async (chunk: PendingChunk) => uploadOutcomeOf(await sendChunk(chunk)),
            onChange: showUploads,
            store: pendingStore,
          });
          queuesRef.current.set(lectureId, queue);
          for (const chunk of chunks) queue.add(chunk);
        }
      },
      (error: unknown) => console.warn("[recorder] couldn't read the recordings saved on this device", error),
    );
    return () => {
      cancelled = true;
    };
  }, [classId, pendingStore]);

  function retryRefused(lectureId: string) {
    queuesRef.current.get(lectureId)?.retryRejected();
  }

  async function leaveOutRefused(lectureId: string) {
    await queuesRef.current.get(lectureId)?.leaveOutRejected();
    queuesRef.current.delete(lectureId);
    setResends((previous) => previous.filter((resend) => resend.lectureId !== lectureId));
  }

  return { resends, retryRefused, leaveOutRefused };
}

import type { ChunkStore, ChunkTiming } from "./upload-queue";

/** A recorded chunk the server doesn't have yet, with enough context to send it from a later visit. */
export type PendingChunk = ChunkTiming & {
  lectureId: string;
  classId: string;
  topic: string;
  audio: Blob;
  savedAt: number;
};

export type PendingChunkStore = ChunkStore<PendingChunk> & {
  listForClass(classId: string): Promise<PendingChunk[]>;
  removeForLecture(lectureId: string): Promise<void>;
};

const DATABASE_NAME = "echo";
const DATABASE_VERSION = 1;
const STORE_NAME = "pending-chunks";
const CLASS_INDEX = "classId";

/** Null where the browser has no IndexedDB; recording then works as before, without the safety net. */
export function openPendingChunkStore(): PendingChunkStore | null {
  if (typeof indexedDB === "undefined") return null;
  let opening: Promise<IDBDatabase> | null = null;
  const database = () => (opening ??= openDatabase());

  return {
    async save(chunk) {
      await inTransaction(await database(), "readwrite", (store) => store.put(chunk));
    },
    async remove(chunk) {
      await inTransaction(await database(), "readwrite", (store) => store.delete([chunk.lectureId, chunk.position]));
    },
    async removeForLecture(lectureId) {
      const lectureChunks = IDBKeyRange.bound([lectureId, -Infinity], [lectureId, Infinity]);
      await inTransaction(await database(), "readwrite", (store) => store.delete(lectureChunks));
    },
    async listForClass(classId) {
      const chunks = await inTransaction(await database(), "readonly", (store) =>
        store.index(CLASS_INDEX).getAll(classId),
      );
      return (chunks as PendingChunk[]).sort((a, b) => a.lectureId.localeCompare(b.lectureId) || a.position - b.position);
    },
  };
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(STORE_NAME, { keyPath: ["lectureId", "position"] });
      store.createIndex(CLASS_INDEX, "classId");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Resolves once the transaction commits, so a resolved save has really reached the disk. */
function inTransaction<T>(
  database: IDBDatabase,
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, mode);
    const request = work(transaction.objectStore(STORE_NAME));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

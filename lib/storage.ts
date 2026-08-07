import type { ProgressData } from "./types";

const DATABASE_NAME = "part107-study-coach";
const STORE_NAME = "progress";
const KEY = "learner";

export const EMPTY_PROGRESS: ProgressData = {
  version: 1,
  attempts: [],
  mockResults: [],
  bookmarks: {},
  reports: [],
  studiedDates: [],
  totalStudySeconds: 0,
  leitner: {},
};

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) request.result.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
export async function loadProgress(): Promise<ProgressData> {
  if (typeof indexedDB === "undefined") return structuredClone(EMPTY_PROGRESS);
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readonly");
    const request = transaction.objectStore(STORE_NAME).get(KEY);
    request.onsuccess = () => resolve(request.result ? { ...structuredClone(EMPTY_PROGRESS), ...request.result } : structuredClone(EMPTY_PROGRESS));
    request.onerror = () => reject(request.error);
    transaction.oncomplete = () => database.close();
  });
}

export async function saveProgress(progress: ProgressData): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).put(progress, KEY);
    transaction.oncomplete = () => { database.close(); resolve(); };
    transaction.onerror = () => reject(transaction.error);
  });
}

export function validateImport(value: unknown): ProgressData {
  if (!value || typeof value !== "object") throw new Error("The selected file is not a progress export.");
  const candidate = value as Partial<ProgressData>;
  if (candidate.version !== 1 || !Array.isArray(candidate.attempts) || !Array.isArray(candidate.mockResults)) throw new Error("Unsupported or incomplete progress export.");
  return { ...structuredClone(EMPTY_PROGRESS), ...candidate } as ProgressData;
}

export async function exportProgress(progress: ProgressData) {
  const blob = new Blob([JSON.stringify({ ...progress, exportedAt: new Date().toISOString() }, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `part-107-study-progress-${new Date().toISOString().slice(0, 10)}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}

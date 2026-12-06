import type {
  ChapterStudyPayload,
  StudyDocument,
  TutorMessage,
  WorkspaceLayoutMode,
} from '../types/study';

const DB_NAME = 'axiom_study_db';
const DB_VERSION = 1;
const STORE_KV = 'kv_store';

const LS_DOCS_KEY = 'axiom_documents_v1';
const LS_PREFS_KEY = 'axiom_workspace_prefs_v1';

export interface WorkspacePreferences {
  activeDocId: string;
  activeChapterId: string;
  leftOpen: boolean;
  rightOpen: boolean;
  layoutMode: WorkspaceLayoutMode;
  splitRatio: number;
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_KV)) {
          db.createObjectStore(STORE_KV);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openDb();
  if (!db) {
    try {
      const raw = localStorage.getItem(`axiom_idb_${key}`);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_KV, 'readonly');
      const store = tx.objectStore(STORE_KV);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  const db = await openDb();
  if (!db) {
    try {
      localStorage.setItem(`axiom_idb_${key}`, JSON.stringify(value));
    } catch {
      // Ignore quota errors on fallback
    }
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_KV, 'readwrite');
      const store = tx.objectStore(STORE_KV);
      store.put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbDelete(key: string): Promise<void> {
  const db = await openDb();
  if (!db) {
    try {
      localStorage.removeItem(`axiom_idb_${key}`);
    } catch {
      // Ignore
    }
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_KV, 'readwrite');
      tx.objectStore(STORE_KV).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function loadSavedDocuments(): StudyDocument[] | null {
  try {
    const raw = localStorage.getItem(LS_DOCS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StudyDocument[]) : null;
  } catch {
    return null;
  }
}

export function saveDocuments(docs: StudyDocument[]): void {
  try {
    localStorage.setItem(LS_DOCS_KEY, JSON.stringify(docs));
  } catch {
    // Ignore storage error
  }
}

export function loadWorkspacePrefs(): Partial<WorkspacePreferences> | null {
  try {
    const raw = localStorage.getItem(LS_PREFS_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<WorkspacePreferences>;
  } catch {
    return null;
  }
}

export function saveWorkspacePrefs(prefs: WorkspacePreferences): void {
  try {
    localStorage.setItem(LS_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore
  }
}

export async function loadChapterPayload(
  docId: string,
  chapterId: string
): Promise<ChapterStudyPayload | null> {
  return idbGet<ChapterStudyPayload>(`chapter:${docId}:${chapterId}`);
}

export async function saveChapterPayload(
  docId: string,
  chapterId: string,
  payload: ChapterStudyPayload
): Promise<void> {
  await idbSet(`chapter:${docId}:${chapterId}`, payload);
}

export async function loadChapterMessages(
  docId: string,
  chapterId: string
): Promise<TutorMessage[] | null> {
  return idbGet<TutorMessage[]>(`chat:${docId}:${chapterId}`);
}

export async function saveChapterMessages(
  docId: string,
  chapterId: string,
  messages: TutorMessage[]
): Promise<void> {
  await idbSet(`chat:${docId}:${chapterId}`, messages);
}

export async function savePdfBase64(docId: string, base64: string): Promise<void> {
  await idbSet(`pdf:${docId}`, base64);
}

export async function loadPdfBase64(docId: string): Promise<string | null> {
  return idbGet<string>(`pdf:${docId}`);
}

export async function deleteDocumentAssets(docId: string, chapterIds: string[]): Promise<void> {
  await idbDelete(`pdf:${docId}`);
  await Promise.all(
    chapterIds.flatMap((cid) => [
      idbDelete(`chapter:${docId}:${cid}`),
      idbDelete(`chat:${docId}:${cid}`),
    ])
  );
}

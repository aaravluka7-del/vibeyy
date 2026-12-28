import type { SharedPayload } from '../types';

/**
 * Temporary IndexedDB handoff queue used strictly to transfer files/links
 * received from Android's native Share menu (POST /share-target in sw.ts)
 * into the Vibeyy Upload screen. Records are deleted immediately upon read.
 * Never used as permanent video hosting.
 */

export const SHARE_DB_NAME = 'vibeyy_share_target_db';
export const SHARE_STORE_NAME = 'incoming';
export const SHARE_KEY = 'latest';
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB

export const ALLOWED_VIDEO_EXTENSIONS = ['.mp4', '.webm', '.mov', '.m4v', '.3gp', '.ogv'];

export function isSupportedVideoFile(file: File): boolean {
  const type = (file.type || '').toLowerCase();
  if (type.startsWith('video/')) return true;
  const name = (file.name || '').toLowerCase();
  return ALLOWED_VIDEO_EXTENSIONS.some((ext) => name.endsWith(ext));
}

function openShareDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(SHARE_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SHARE_STORE_NAME)) {
        db.createObjectStore(SHARE_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function consumeSharedTarget(): Promise<SharedPayload | null> {
  if (typeof indexedDB === 'undefined') return null;
  try {
    const db = await openShareDb();
    const record = await new Promise<SharedPayload | null>((resolve, reject) => {
      const tx = db.transaction(SHARE_STORE_NAME, 'readwrite');
      const store = tx.objectStore(SHARE_STORE_NAME);
      const getReq = store.get(SHARE_KEY);
      getReq.onsuccess = () => {
        const val = getReq.result as SharedPayload | undefined;
        store.delete(SHARE_KEY);
        resolve(val || null);
      };
      getReq.onerror = () => reject(getReq.error);
    });
    db.close();
    if (!record) return null;
    // Discard stale share intents older than 10 minutes
    if (record.timestamp && Date.now() - record.timestamp > 10 * 60 * 1000) {
      return null;
    }
    return record;
  } catch (err) {
    console.warn('Could not read shared payload queue:', err);
    return null;
  }
}

export function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

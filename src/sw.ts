/// <reference lib="webworker" />
declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<string | { url: string; revision: string | null }>;
};

const CACHE_NAME = 'vibeyy-static-v2';
const FONT_CACHE_NAME = 'vibeyy-fonts-v1';
const SHARE_DB_NAME = 'vibeyy_share_target_db';
const SHARE_STORE_NAME = 'incoming';
const SHARE_KEY = 'latest';
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
const ALLOWED_EXT = ['.mp4', '.webm', '.mov', '.m4v', '.3gp', '.ogv'];

// Read injected manifest list from vite-plugin-pwa injectManifest
const PRECACHE_ENTRIES = self.__WB_MANIFEST || [];
const PRECACHE_URLS = PRECACHE_ENTRIES.map((entry) =>
  typeof entry === 'string' ? entry : entry.url
).filter((u) => !u.startsWith('/__'));

function isAllowedVideo(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  if (mime.startsWith('video/')) return true;
  const name = (file.name || '').toLowerCase();
  return ALLOWED_EXT.some((ext) => name.endsWith(ext));
}

function extractIgUrl(raw: string): string {
  if (!raw) return '';
  const match = raw.match(/https?:\/\/(?:www\.)?instagram\.com\/(?:reel|reels|p)\/[A-Za-z0-9_\-]+(?:\/[^\s]*)?/i);
  if (!match) return '';
  const clean = match[0].split('?')[0].replace(/\/$/, '');
  return clean.startsWith('http://') ? clean.replace('http://', 'https://') : clean;
}

function saveSharePayload(payload: Record<string, unknown>): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(SHARE_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SHARE_STORE_NAME)) {
        db.createObjectStore(SHARE_STORE_NAME);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction(SHARE_STORE_NAME, 'readwrite');
      tx.objectStore(SHARE_STORE_NAME).put(payload, SHARE_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    };
    req.onerror = () => reject(req.error);
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.allSettled(
        PRECACHE_URLS.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined)
        )
      );
      await self.skipWaiting();
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((n) => n !== CACHE_NAME && n !== FONT_CACHE_NAME)
          .map((n) => caches.delete(n))
      );
      await self.clients.claim();
    })()
  );
});

async function handleShareTargetPost(request: Request): Promise<Response> {
  try {
    const formData = await request.formData();
    const title = String(formData.get('title') || '').slice(0, 120);
    const text = String(formData.get('text') || '').slice(0, 500);
    const url = String(formData.get('url') || '').slice(0, 600);
    const igUrl = extractIgUrl(url) || extractIgUrl(text);

    // Inspect video file field(s) shared via Android native Share menu
    const candidates = [
      ...formData.getAll('video'),
      ...formData.getAll('media'),
      ...formData.getAll('file'),
    ];
    const sharedFile = candidates.find((entry): entry is File => entry instanceof File && entry.size > 0);

    if (sharedFile) {
      if (!isAllowedVideo(sharedFile)) {
        await saveSharePayload({
          kind: 'rejected',
          title,
          text,
          url,
          instagramUrl: igUrl,
          videoFile: null,
          rejectedReason: 'Only video files (MP4, WebM, MOV) can be uploaded to Vibeyy.',
          timestamp: Date.now(),
        });
      } else if (sharedFile.size > MAX_VIDEO_BYTES) {
        await saveSharePayload({
          kind: 'rejected',
          title,
          text,
          url,
          instagramUrl: igUrl,
          videoFile: null,
          rejectedReason: 'The shared video exceeds the 50 MB upload limit.',
          timestamp: Date.now(),
        });
      } else {
        await saveSharePayload({
          kind: 'video',
          title,
          text,
          url,
          instagramUrl: igUrl,
          videoFile: sharedFile,
          timestamp: Date.now(),
        });
      }
    } else {
      // Only URL/text shared (for example an Instagram Reel link, not a video file)
      await saveSharePayload({
        kind: 'link',
        title,
        text,
        url,
        instagramUrl: igUrl,
        videoFile: null,
        timestamp: Date.now(),
      });
    }
  } catch (err) {
    console.warn('Share target handling error:', err);
  }

  return Response.redirect('/?shared=1', 303);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Handle Android native Share menu POST with video file or link
  if (request.method === 'POST' && url.origin === self.location.origin && url.pathname === '/share-target') {
    event.respondWith(handleShareTargetPost(request));
    return;
  }

  // Only handle GET requests for caching
  if (request.method !== 'GET') return;

  // Never intercept Firebase Auth helper routes, Firestore, Storage, or Google OAuth APIs
  if (
    url.pathname.startsWith('/__/') ||
    url.hostname.includes('googleapis.com') ||
    url.hostname.includes('firebaseapp.com') ||
    url.hostname.includes('firebaseio.com') ||
    url.hostname.includes('firebasestorage.app') ||
    url.hostname.includes('accounts.google.com')
  ) {
    return;
  }

  // Cache Google Fonts stylesheets and font binaries
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      caches.open(FONT_CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const fresh = await fetch(request);
        if (fresh.ok || fresh.type === 'opaque') {
          await cache.put(request, fresh.clone());
        }
        return fresh;
      })
    );
    return;
  }

  // Only cache same-origin app assets
  if (url.origin !== self.location.origin) return;

  // Navigation requests: network-first with cached SPA fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(CACHE_NAME);
        return (await cache.match('/index.html')) || Response.error();
      })
    );
    return;
  }

  // Static app assets: cache-first with network fallback
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (
          response.ok &&
          (url.pathname.startsWith('/assets/') ||
            url.pathname.startsWith('/src/assets/images/') ||
            url.pathname.endsWith('.png') ||
            url.pathname.endsWith('.svg'))
        ) {
          const clone = response.clone();
          void caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      });
    })
  );
});

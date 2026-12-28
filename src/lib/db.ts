import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytes,
  uploadBytesResumable,
} from 'firebase/storage';
import {
  CURATED_CREATORS,
  normalizeUsernameInput,
} from './catalog';
import {
  auth,
  db,
  handleFirestoreError,
  isTransientFirestoreError,
  OperationType,
  storage,
} from './firebase';
import {
  VALIDATION,
  type AudioPreset,
  type Genre,
  type MediaType,
  type Reel,
  type ReelComment,
  type UserProfile,
} from '../types';

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

function mapUserDoc(data: Record<string, unknown>): UserProfile {
  return {
    uid: String(data.uid || ''),
    username: String(data.username || ''),
    displayName: String(data.displayName || 'Listener'),
    bio: String(data.bio || ''),
    avatarUrl: String(data.avatarUrl || ''),
    favoriteGenres: Array.isArray(data.favoriteGenres)
      ? data.favoriteGenres.filter((g): g is string => typeof g === 'string').slice(0, 5)
      : [],
    followersCount: typeof data.followersCount === 'number' ? data.followersCount : 0,
    followingCount: typeof data.followingCount === 'number' ? data.followingCount : 0,
    reelsCount: typeof data.reelsCount === 'number' ? data.reelsCount : 0,
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

function mapReelDoc(data: Record<string, unknown>): Reel {
  return {
    id: String(data.id || ''),
    authorId: String(data.authorId || ''),
    authorUsername: String(data.authorUsername || ''),
    authorDisplayName: String(data.authorDisplayName || ''),
    authorAvatarUrl: String(data.authorAvatarUrl || ''),
    title: String(data.title || ''),
    artistName: String(data.artistName || ''),
    caption: String(data.caption || ''),
    genre: (data.genre as Genre) || 'Indie',
    durationSec: typeof data.durationSec === 'number' ? data.durationSec : 30,
    bpm: typeof data.bpm === 'number' ? data.bpm : 90,
    mediaType: (data.mediaType as MediaType) || 'studio',
    videoUrl: String(data.videoUrl || ''),
    instagramUrl: String(data.instagramUrl || ''),
    posterUrl: String(data.posterUrl || ''),
    audioPreset: (data.audioPreset as AudioPreset) || 'none',
    visibility: 'public',
    likesCount: typeof data.likesCount === 'number' ? data.likesCount : 0,
    commentsCount: typeof data.commentsCount === 'number' ? data.commentsCount : 0,
    sharesCount: typeof data.sharesCount === 'number' ? data.sharesCount : 0,
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

function mapCommentDoc(data: Record<string, unknown>): ReelComment {
  return {
    id: String(data.id || ''),
    reelId: String(data.reelId || ''),
    authorId: String(data.authorId || ''),
    authorUsername: String(data.authorUsername || ''),
    authorDisplayName: String(data.authorDisplayName || ''),
    authorAvatarUrl: String(data.authorAvatarUrl || ''),
    text: String(data.text || ''),
    createdAtMs: toMillis(data.createdAt),
  };
}

function sanitizeSafeUrl(raw: string, maxLen: number): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('https://') || trimmed.startsWith('/src/assets/images/')) {
    return trimmed.slice(0, maxLen);
  }
  return '';
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  if (!uid) return null;
  if (CURATED_CREATORS[uid]) return CURATED_CREATORS[uid];
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return mapUserDoc(snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchFeaturedCreators(maxCount = 12): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(collection(db, path), orderBy('followersCount', 'desc'), limit(maxCount));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapUserDoc(d.data()));
  } catch (error) {
    console.warn('Could not load creator directory:', error);
    return [];
  }
}

export async function checkUsernameAvailable(rawUsername: string): Promise<boolean> {
  const username = normalizeUsernameInput(rawUsername);
  if (username.length < VALIDATION.usernameMin || !VALIDATION.usernameRegex.test(username)) {
    return false;
  }
  const takenByCurated = Object.values(CURATED_CREATORS).some((c) => c.username === username);
  if (takenByCurated) return false;

  const path = `usernames/${username}`;
  try {
    const snap = await getDoc(doc(db, 'usernames', username));
    return !snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createProfileWithUsername(params: {
  uid: string;
  email: string;
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
  favoriteGenres: string[];
}): Promise<UserProfile> {
  const username = normalizeUsernameInput(params.username);
  if (username.length < VALIDATION.usernameMin || username.length > VALIDATION.usernameMax) {
    throw new Error('Username must be 3 to 24 characters.');
  }
  const available = await checkUsernameAvailable(username);
  if (!available) {
    throw new Error('That username is already taken.');
  }

  const displayName = params.displayName.trim().slice(0, VALIDATION.displayNameMax) || username;
  const bio = params.bio.trim().slice(0, VALIDATION.bioMax);
  const avatarUrl = sanitizeSafeUrl(params.avatarUrl, 600);
  const favoriteGenres = params.favoriteGenres.slice(0, VALIDATION.maxFavoriteGenres);
  const email = (params.email || auth.currentUser?.email || 'user@vibeyy.app').slice(0, 254);

  const batch = writeBatch(db);
  const ts = serverTimestamp();

  batch.set(doc(db, 'usernames', username), {
    uid: params.uid,
    username,
    createdAt: ts,
  });

  batch.set(doc(db, 'users', params.uid), {
    uid: params.uid,
    username,
    displayName,
    bio,
    avatarUrl,
    favoriteGenres,
    followersCount: 0,
    followingCount: 0,
    reelsCount: 0,
    createdAt: ts,
    updatedAt: ts,
  });

  batch.set(doc(db, 'userSecrets', params.uid), {
    uid: params.uid,
    email,
    updatedAt: ts,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${params.uid}`);
  }

  const now = Date.now();
  return {
    uid: params.uid,
    username,
    displayName,
    bio,
    avatarUrl,
    favoriteGenres,
    followersCount: 0,
    followingCount: 0,
    reelsCount: 0,
    createdAtMs: now,
    updatedAtMs: now,
  };
}

export async function updateUserProfile(
  uid: string,
  updates: { displayName: string; bio: string; avatarUrl: string; favoriteGenres: string[] }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: updates.displayName.trim().slice(0, VALIDATION.displayNameMax),
      bio: updates.bio.trim().slice(0, VALIDATION.bioMax),
      avatarUrl: sanitizeSafeUrl(updates.avatarUrl, 600),
      favoriteGenres: updates.favoriteGenres.slice(0, VALIDATION.maxFavoriteGenres),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function changeUsername(
  uid: string,
  oldUsername: string,
  rawNewUsername: string
): Promise<string> {
  const newUsername = normalizeUsernameInput(rawNewUsername);
  if (newUsername === oldUsername) return oldUsername;
  if (newUsername.length < VALIDATION.usernameMin || newUsername.length > VALIDATION.usernameMax) {
    throw new Error('Username must be 3 to 24 characters.');
  }
  const available = await checkUsernameAvailable(newUsername);
  if (!available) throw new Error('That username is already taken.');

  const batch = writeBatch(db);
  const ts = serverTimestamp();

  batch.set(doc(db, 'usernames', newUsername), {
    uid,
    username: newUsername,
    createdAt: ts,
  });
  batch.update(doc(db, 'users', uid), {
    username: newUsername,
    updatedAt: ts,
  });
  batch.delete(doc(db, 'usernames', oldUsername));

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `usernames/${newUsername}`);
  }
  return newUsername;
}

export async function fetchPublicReels(maxCount = 40): Promise<Reel[]> {
  const path = 'reels';
  try {
    const q = query(
      collection(db, path),
      where('visibility', '==', 'public'),
      orderBy('createdAt', 'desc'),
      limit(maxCount)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapReelDoc(d.data()));
  } catch (error) {
    if (isTransientFirestoreError(error)) {
      return [];
    }
    // Fallback if composite index is still building
    try {
      const qSimple = query(
        collection(db, path),
        where('visibility', '==', 'public'),
        limit(maxCount)
      );
      const snap = await getDocs(qSimple);
      return snap.docs
        .map((d) => mapReelDoc(d.data()))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
    } catch (innerError) {
      if (isTransientFirestoreError(innerError)) {
        return [];
      }
      handleFirestoreError(innerError, OperationType.LIST, path);
    }
  }
}

export function subscribePublicReels(
  maxCount: number,
  onUpdate: (reels: Reel[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const path = 'reels';
  let activeUnsub: Unsubscribe | null = null;
  let usingFallback = false;

  const startOrdered = () => {
    const q = query(
      collection(db, path),
      where('visibility', '==', 'public'),
      orderBy('createdAt', 'desc'),
      limit(maxCount)
    );
    activeUnsub = onSnapshot(
      q,
      (snap) => {
        onUpdate(snap.docs.map((d) => mapReelDoc(d.data())));
      },
      (error) => {
        if (!usingFallback && !isTransientFirestoreError(error)) {
          usingFallback = true;
          startFallback();
          return;
        }
        if (onError) onError(error);
      }
    );
  };

  const startFallback = () => {
    const qSimple = query(
      collection(db, path),
      where('visibility', '==', 'public'),
      limit(maxCount)
    );
    activeUnsub = onSnapshot(
      qSimple,
      (snap) => {
        const sorted = snap.docs
          .map((d) => mapReelDoc(d.data()))
          .sort((a, b) => b.createdAtMs - a.createdAtMs);
        onUpdate(sorted);
      },
      (error) => {
        if (onError) onError(error);
      }
    );
  };

  startOrdered();
  return () => {
    if (activeUnsub) activeUnsub();
  };
}

export function getStorageErrorMessage(error: unknown): string {
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';

  switch (code) {
    case 'storage/unauthorized':
    case 'storage/unauthenticated':
      return 'Upload permission denied. Sign in again and confirm Firebase Storage rules from storage.rules are deployed.';
    case 'storage/bucket-not-found':
    case 'storage/project-not-found':
      return 'Firebase Storage bucket is not initialized yet. Enable Storage in Firebase Console.';
    case 'storage/quota-exceeded':
      return 'Cloud storage quota exceeded. Please try again later or free up space in Firebase Storage.';
    case 'storage/canceled':
      return 'Video upload was canceled.';
    case 'storage/retry-limit-exceeded':
      return 'Upload timed out due to a weak connection. Please retry.';
    case 'storage/invalid-checksum':
      return 'Video transfer was corrupted. Please retry the upload.';
    default: {
      const raw = error instanceof Error ? error.message : '';
      if (raw.toLowerCase().includes('storage') && raw.toLowerCase().includes('not')) {
        return raw;
      }
      return 'Could not upload video to cloud storage. Check your connection and Firebase Storage setup.';
    }
  }
}

export function generateReelId(): string {
  return `reel_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function uploadVideoToStorage(
  file: File,
  uid: string,
  reelId: string,
  onProgress?: (pct: number) => void
): Promise<string> {
  const rawExt = (file.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '');
  const safeExt = ['mp4', 'webm', 'mov', 'm4v', '3gp', 'ogv'].includes(rawExt) ? rawExt : 'mp4';
  const storagePath = `reels/${uid}/${reelId}.${safeExt}`;
  const storageRef = ref(storage, storagePath);

  const extToMime: Record<string, string> = {
    mp4: 'video/mp4',
    webm: 'video/webm',
    mov: 'video/quicktime',
    m4v: 'video/x-m4v',
    '3gp': 'video/3gpp',
    ogv: 'video/ogg',
  };
  const allowedMimes = new Set(Object.values(extToMime));
  const rawMime = (file.type || '').toLowerCase();
  const contentType = allowedMimes.has(rawMime)
    ? rawMime
    : rawMime === 'video/m4v'
      ? 'video/x-m4v'
      : rawMime === 'video/3gp'
        ? 'video/3gpp'
        : extToMime[safeExt] || 'video/mp4';

  return new Promise((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, file, {
      contentType,
      customMetadata: {
        ownerId: uid,
        reelId,
      },
    });
    task.on(
      'state_changed',
      (snap) => {
        if (onProgress && snap.totalBytes > 0) {
          onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
        }
      },
      (err) => {
        reject(new Error(getStorageErrorMessage(err)));
      },
      async () => {
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          resolve(url);
        } catch (err) {
          reject(new Error(getStorageErrorMessage(err)));
        }
      }
    );
  });
}

export async function uploadThumbnailToStorage(
  blob: Blob,
  uid: string,
  reelId: string
): Promise<string> {
  const storagePath = `thumbnails/${uid}/${reelId}.jpg`;
  const storageRef = ref(storage, storagePath);
  try {
    const snap = await uploadBytes(storageRef, blob, {
      contentType: 'image/jpeg',
      customMetadata: {
        ownerId: uid,
        reelId,
      },
    });
    return await getDownloadURL(snap.ref);
  } catch (err) {
    throw new Error(getStorageErrorMessage(err));
  }
}

export async function createReel(
  author: UserProfile,
  input: {
    reelId?: string;
    title: string;
    artistName: string;
    caption: string;
    genre: Genre;
    durationSec: number;
    bpm: number;
    mediaType: MediaType;
    videoUrl: string;
    instagramUrl: string;
    posterUrl: string;
    audioPreset: AudioPreset;
  }
): Promise<Reel> {
  const reelId = input.reelId && VALIDATION.idRegex.test(input.reelId)
    ? input.reelId
    : generateReelId();
  const title = input.title.trim().slice(0, VALIDATION.titleMax);
  const artistName = input.artistName.trim().slice(0, VALIDATION.artistNameMax) || author.displayName;
  const caption = input.caption.trim().slice(0, VALIDATION.captionMax);
  const durationSec = Math.max(
    VALIDATION.durationMin,
    Math.min(VALIDATION.durationMax, Math.round(input.durationSec || 30))
  );
  const bpm = Math.max(
    VALIDATION.bpmMin,
    Math.min(VALIDATION.bpmMax, Math.round(input.bpm || 90))
  );

  const videoUrl = sanitizeSafeUrl(input.videoUrl, VALIDATION.videoUrlMax);
  const instagramUrl = sanitizeSafeUrl(input.instagramUrl, VALIDATION.instagramUrlMax);
  const posterUrl = sanitizeSafeUrl(input.posterUrl, VALIDATION.posterUrlMax);

  const batch = writeBatch(db);
  const ts = serverTimestamp();

  batch.set(doc(db, 'reels', reelId), {
    id: reelId,
    authorId: author.uid,
    authorUsername: author.username,
    authorDisplayName: author.displayName,
    authorAvatarUrl: sanitizeSafeUrl(author.avatarUrl, 600),
    title,
    artistName,
    caption,
    genre: input.genre,
    durationSec,
    bpm,
    mediaType: input.mediaType,
    videoUrl,
    instagramUrl,
    posterUrl,
    audioPreset: input.audioPreset,
    visibility: 'public',
    likesCount: 0,
    commentsCount: 0,
    sharesCount: 0,
    createdAt: ts,
    updatedAt: ts,
  });

  batch.update(doc(db, 'users', author.uid), {
    reelsCount: increment(1),
    updatedAt: ts,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reels/${reelId}`);
  }

  const now = Date.now();
  return {
    id: reelId,
    authorId: author.uid,
    authorUsername: author.username,
    authorDisplayName: author.displayName,
    authorAvatarUrl: sanitizeSafeUrl(author.avatarUrl, 600),
    title,
    artistName,
    caption,
    genre: input.genre,
    durationSec,
    bpm,
    mediaType: input.mediaType,
    videoUrl,
    instagramUrl,
    posterUrl,
    audioPreset: input.audioPreset,
    visibility: 'public',
    likesCount: 0,
    commentsCount: 0,
    sharesCount: 0,
    createdAtMs: now,
    updatedAtMs: now,
  };
}

export async function deleteReel(
  reelId: string,
  authorId: string,
  media?: { videoUrl?: string; posterUrl?: string }
): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'reels', reelId));
  batch.update(doc(db, 'users', authorId), {
    reelsCount: increment(-1),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `reels/${reelId}`);
  }

  // Best-effort cleanup of uploaded Firebase Storage media owned by this user
  const urlsToClean = [media?.videoUrl, media?.posterUrl].filter(
    (u): u is string =>
      typeof u === 'string' &&
      u.startsWith('https://firebasestorage.googleapis.com/')
  );
  await Promise.allSettled(
    urlsToClean.map((url) => deleteObject(ref(storage, url)).catch(() => undefined))
  );
}

export async function hasUserLikedReel(reelId: string, userId: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'reels', reelId, 'likes', userId));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function toggleReelLike(
  reelId: string,
  userId: string,
  currentlyLiked: boolean
): Promise<boolean> {
  const batch = writeBatch(db);
  const ts = serverTimestamp();
  const likeRef = doc(db, 'reels', reelId, 'likes', userId);
  const reelRef = doc(db, 'reels', reelId);

  if (currentlyLiked) {
    batch.delete(likeRef);
    batch.update(reelRef, { likesCount: increment(-1), updatedAt: ts });
  } else {
    batch.set(likeRef, { userId, reelId, createdAt: ts });
    batch.update(reelRef, { likesCount: increment(1), updatedAt: ts });
  }

  try {
    await batch.commit();
    return !currentlyLiked;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `reels/${reelId}/likes/${userId}`);
  }
}

export async function fetchReelComments(reelId: string, maxCount = 50): Promise<ReelComment[]> {
  const path = `reels/${reelId}/comments`;
  try {
    const q = query(
      collection(db, 'reels', reelId, 'comments'),
      where('reelId', '==', reelId),
      orderBy('createdAt', 'desc'),
      limit(maxCount)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapCommentDoc(d.data()));
  } catch {
    try {
      const qSimple = query(
        collection(db, 'reels', reelId, 'comments'),
        where('reelId', '==', reelId),
        limit(maxCount)
      );
      const snap = await getDocs(qSimple);
      return snap.docs
        .map((d) => mapCommentDoc(d.data()))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }
}

export async function addReelComment(
  reelId: string,
  author: UserProfile,
  rawText: string
): Promise<ReelComment> {
  const text = rawText.trim().slice(0, VALIDATION.commentMax);
  if (!text) throw new Error('Comment cannot be empty.');
  const commentId = `c_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const batch = writeBatch(db);
  const ts = serverTimestamp();

  batch.set(doc(db, 'reels', reelId, 'comments', commentId), {
    id: commentId,
    reelId,
    authorId: author.uid,
    authorUsername: author.username,
    authorDisplayName: author.displayName,
    authorAvatarUrl: sanitizeSafeUrl(author.avatarUrl, 600),
    text,
    createdAt: ts,
  });

  batch.update(doc(db, 'reels', reelId), {
    commentsCount: increment(1),
    updatedAt: ts,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reels/${reelId}/comments/${commentId}`);
  }

  return {
    id: commentId,
    reelId,
    authorId: author.uid,
    authorUsername: author.username,
    authorDisplayName: author.displayName,
    authorAvatarUrl: sanitizeSafeUrl(author.avatarUrl, 600),
    text,
    createdAtMs: Date.now(),
  };
}

export async function deleteReelComment(reelId: string, commentId: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'reels', reelId, 'comments', commentId));
  batch.update(doc(db, 'reels', reelId), {
    commentsCount: increment(-1),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `reels/${reelId}/comments/${commentId}`);
  }
}

export async function incrementReelShareCount(reelId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'reels', reelId), {
      sharesCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Could not increment share count:', error);
  }
}

export async function fetchFollowingIds(userId: string): Promise<string[]> {
  const path = 'follows';
  try {
    const q = query(
      collection(db, path),
      where('followerId', '==', userId),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => String(d.data().followingId || '')).filter(Boolean);
  } catch (error) {
    console.warn('Could not load following list:', error);
    return [];
  }
}

export async function toggleFollowCreator(
  followerId: string,
  followingId: string,
  currentlyFollowing: boolean
): Promise<boolean> {
  if (followerId === followingId) return false;
  const followId = `${followerId}_${followingId}`;
  const batch = writeBatch(db);
  const ts = serverTimestamp();

  const followRef = doc(db, 'follows', followId);
  const targetRef = doc(db, 'users', followingId);
  const selfRef = doc(db, 'users', followerId);

  if (currentlyFollowing) {
    batch.delete(followRef);
    batch.update(targetRef, { followersCount: increment(-1), updatedAt: ts });
    batch.update(selfRef, { followingCount: increment(-1), updatedAt: ts });
  } else {
    batch.set(followRef, { followerId, followingId, createdAt: ts });
    batch.update(targetRef, { followersCount: increment(1), updatedAt: ts });
    batch.update(selfRef, { followingCount: increment(1), updatedAt: ts });
  }

  try {
    await batch.commit();
    return !currentlyFollowing;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `follows/${followId}`);
  }
}

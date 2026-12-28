import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
  type UserCredential,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

// Pass explicit firestoreDatabaseId and enable auto-detected long polling
// for reliable connections across proxies, firewalls, and embedded iframes.
function createDbInstance(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        experimentalAutoDetectLongPolling: true,
        ignoreUndefinedProperties: true,
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createDbInstance();
export const auth = getAuth(app);
export const storage = getStorage(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account',
});

// Explicitly persist Auth session across browser restarts & installed PWA launches
const persistenceReady: Promise<void> = (async () => {
  if (typeof window === 'undefined') return;
  try {
    await setPersistence(auth, indexedDBLocalPersistence);
  } catch {
    try {
      await setPersistence(auth, browserLocalPersistence);
    } catch (err) {
      console.warn('Could not configure persistent auth storage:', err);
    }
  }
})();

export function isRunningInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function isStandaloneApp(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

/**
 * Initiates Google Sign-In using persistent session storage.
 * Uses popup first (works inside iframes, desktop browsers, and most mobile browsers),
 * and falls back to redirect on standalone/mobile environments when popups are blocked.
 */
export async function signInWithGoogle(): Promise<UserCredential | null> {
  await persistenceReady;

  try {
    return await signInWithPopup(auth, googleProvider);
  } catch (err) {
    const code = getFirebaseErrorCode(err);
    const canFallbackToRedirect =
      !isRunningInIframe() &&
      (code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment' ||
        (isStandaloneApp() && code === 'auth/web-storage-unsupported'));

    if (canFallbackToRedirect) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw err;
  }
}

/**
 * Resolves any pending OAuth redirect login when the browser returns from Google.
 */
export async function resolveGoogleRedirect(): Promise<UserCredential | null> {
  await persistenceReady;
  try {
    return await getRedirectResult(auth);
  } catch (err) {
    const code = getFirebaseErrorCode(err);
    if (code && code !== 'auth/no-auth-event') {
      throw err;
    }
    return null;
  }
}

export function getFirebaseErrorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    return String((error as { code?: unknown }).code || '');
  }
  const msg = error instanceof Error ? error.message : String(error || '');
  const match = msg.match(/\((auth\/[a-z0-9\-]+)\)/i) || msg.match(/\[code=([a-z0-9\-]+)\]/i);
  return match ? match[1].toLowerCase() : '';
}

export function getAuthErrorMessage(error: unknown): string {
  const code = getFirebaseErrorCode(error);
  const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';

  switch (code) {
    case 'auth/unauthorized-domain':
      return `Sign-in is not yet authorized for "${host}". Add this domain in Firebase Console → Authentication → Settings → Authorized domains.`;
    case 'auth/popup-closed-by-user':
      return 'Sign-in window was closed before completing. Please try again.';
    case 'auth/cancelled-popup-request':
      return 'Another sign-in window is already open. Please complete or close it first.';
    case 'auth/popup-blocked':
      return 'Pop-ups were blocked by your browser. Allow pop-ups for Vibeyy or open it directly in Chrome/Edge.';
    case 'auth/network-request-failed':
      return 'Network error during Google Sign-In. Check your internet connection and try again.';
    case 'auth/operation-not-allowed':
      return 'Google Sign-In is disabled in Firebase Console. Enable Google under Authentication → Sign-in method.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using a different sign-in provider.';
    case 'auth/invalid-api-key':
      return 'Invalid Firebase API key in configuration.';
    case 'auth/web-storage-unsupported':
      return 'Browser storage is blocked. Enable cookies/storage or open Vibeyy in a standard browser tab.';
    case 'auth/too-many-requests':
      return 'Too many sign-in attempts. Please wait a minute and try again.';
    default: {
      const raw = error instanceof Error ? error.message : '';
      if (raw.includes('popup-closed-by-user')) {
        return 'Sign-in window was closed before completing. Please try again.';
      }
      return raw
        ? `Google Sign-In failed: ${raw}`
        : 'Could not complete Google Sign-In. Please try again.';
    }
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function isTransientFirestoreError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String((error as { code?: unknown }).code || '') : '';
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    msg.includes('client is offline') ||
    msg.includes('could not reach cloud firestore') ||
    msg.includes('network')
  );
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;
export async function testConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;

  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (isTransientFirestoreError(error)) {
      window.setTimeout(() => {
        void getDocFromServer(doc(db, 'test', 'connection')).catch(() => {
          console.warn('Firestore is temporarily unreachable; using offline/cached mode.');
        });
      }, 2000);
      return;
    }
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firestore is currently offline; retrying when connection stabilizes.');
    }
  }
}

import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const OAUTH_SCOPES = [
  'https://www.googleapis.com/auth/youtube.readonly',
  'https://www.googleapis.com/auth/userinfo.profile',
  'https://www.googleapis.com/auth/userinfo.email',
] as const;

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

interface TokenEntry {
  accessToken: string;
  expiresAt: number;
}

// Strictly in-memory token map keyed by googleSub (never persisted to localStorage/sessionStorage)
const tokenCache = new Map<string, TokenEntry>();
let isSigningIn = false;

export function initAuthListener(onSignedOut?: () => void) {
  return onAuthStateChanged(auth, (user) => {
    if (!user && !isSigningIn) {
      tokenCache.clear();
      if (onSignedOut) onSignedOut();
    }
  });
}

export function getTokenForGoogleSub(googleSub: string): string | null {
  const entry = tokenCache.get(googleSub);
  if (!entry) return null;
  if (Date.now() >= entry.expiresAt) {
    tokenCache.delete(googleSub);
    return null;
  }
  return entry.accessToken;
}

export function clearTokenForGoogleSub(googleSub: string): void {
  tokenCache.delete(googleSub);
}

export function hasLiveToken(googleSub: string): boolean {
  return getTokenForGoogleSub(googleSub) !== null;
}

export async function signInGoogleAccount(loginHint?: string): Promise<{
  accessToken: string;
  fallbackSub: string;
  fallbackName: string;
  fallbackEmail: string;
  fallbackAvatar: string;
}> {
  const provider = new GoogleAuthProvider();
  for (const scope of OAUTH_SCOPES) {
    provider.addScope(scope);
  }
  const customParams: Record<string, string> = {
    prompt: 'select_account',
  };
  if (loginHint) {
    customParams.login_hint = loginHint;
  }
  provider.setCustomParameters(customParams);

  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google sign-in completed, but no OAuth access token was returned.');
    }

    const googleProviderInfo = result.user.providerData.find((p) => p.providerId === 'google.com');
    const fallbackSub = googleProviderInfo?.uid || result.user.uid;
    const accessToken = credential.accessToken;

    // Google OAuth access tokens are valid ~3600s; cache in memory with a small buffer
    tokenCache.set(fallbackSub, {
      accessToken,
      expiresAt: Date.now() + 55 * 60 * 1000,
    });

    return {
      accessToken,
      fallbackSub,
      fallbackName: result.user.displayName || result.user.email || 'Google Account',
      fallbackEmail: result.user.email || '',
      fallbackAvatar: result.user.photoURL || '',
    };
  } finally {
    isSigningIn = false;
  }
}

export function cacheAccountToken(googleSub: string, accessToken: string): void {
  tokenCache.set(googleSub, {
    accessToken,
    expiresAt: Date.now() + 55 * 60 * 1000,
  });
}

export async function signOutAllGoogleSessions(): Promise<void> {
  tokenCache.clear();
  await auth.signOut();
}

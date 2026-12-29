const ACCESS_TOKEN_KEY = "sp_access_token";

let accessTokenMemory: string | null = null;
let refreshPromise: Promise<string | null> | null = null;
let refreshBlockedUntilLogin = false;

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  role: "owner" | "staff" | "admin";
  shopId: string;
  isVerified: boolean;
  imageDataUrl?: string;
  onboardingCompleted: boolean;
  lastLogin?: string | null;
  dashboardLockEnabled?: boolean;
  autoLockTimeout?: string;
};

export type AuthShop = {
  id: string;
  name: string;
  slug?: string;
};

export function getAccessToken() {
  if (accessTokenMemory) return accessTokenMemory;
  if (typeof window === "undefined") return null;
  return localStorage.getItem(ACCESS_TOKEN_KEY);
}

export function setAccessToken(token: string | null) {
  accessTokenMemory = token;
  if (token) refreshBlockedUntilLogin = false;
  if (typeof window === "undefined") return;
  if (token) localStorage.setItem(ACCESS_TOKEN_KEY, token);
  else localStorage.removeItem(ACCESS_TOKEN_KEY);
}

const REFUSED = [400, 401, 403];

/** True when the server refused the session, and false when it could not be reached. */
export const sessionIsOver = (error: unknown) => {
  const status = (error as { response?: { status?: number } } | null)?.response?.status;
  return status !== undefined && REFUSED.includes(status);
};

export async function refreshAccessToken(apiBaseUrl: string) {
  if (refreshBlockedUntilLogin) return null;
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const response = await fetch(`${apiBaseUrl}/auth/refresh`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
      });

      if (!response.ok) {
        // Only a refusal ends the session. A server hiccup must not sign anyone out.
        if (!REFUSED.includes(response.status)) return null;
        setAccessToken(null);
        refreshBlockedUntilLogin = true;
        return null;
      }

      const payload = await response.json();
      const token = payload?.data?.accessToken as string | undefined;
      if (token) {
        setAccessToken(token);
        return token;
      }
      refreshBlockedUntilLogin = true;
      return null;
    } catch {
      return null; // no connection, which says nothing about the session
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

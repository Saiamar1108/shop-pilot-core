import { api, type ApiResponse } from "@/lib/api";
import { clearCache } from "@/lib/apiCache";
import { refreshAccessToken, setAccessToken, type AuthShop, type AuthUser } from "@/lib/auth-store";
import { resolveApiBaseUrl } from "@/lib/api-base-url";

const apiBaseUrl = resolveApiBaseUrl();

export type AuthSession = {
  user: AuthUser;
  shop: AuthShop | null;
  accessToken: string;
};

function apiErrorMessage(error: unknown, fallback: string) {
  const message = (error as { response?: { data?: { message?: unknown } } })?.response?.data
    ?.message;
  return typeof message === "string" && message.trim() ? message : fallback;
}

export async function registerAccount(payload: {
  name: string;
  email: string;
  password: string;
  shopName?: string;
  businessType?: string;
  phone?: string;
  address?: string;
  rememberMe?: boolean;
}) {
  try {
    const response = await api.post<ApiResponse<AuthSession>>("/auth/register", payload);
    clearCache();
    setAccessToken(response.data.data.accessToken);
    return response.data.data;
  } catch (error) {
    throw new Error(
      apiErrorMessage(error, "Your shop was not created. Check the connection and try again."),
    );
  }
}

export async function loginAccount(payload: {
  email: string;
  password: string;
  rememberMe?: boolean;
}) {
  try {
    const response = await api.post<ApiResponse<AuthSession>>("/auth/login", payload);
    clearCache();
    setAccessToken(response.data.data.accessToken);
    return response.data.data;
  } catch (error) {
    throw new Error(
      apiErrorMessage(error, "You are not signed in. Check the connection and try again."),
    );
  }
}

export async function logoutAccount() {
  try {
    await api.post("/auth/logout");
  } finally {
    setAccessToken(null);
    clearCache();
  }
}

export async function fetchCurrentSession() {
  const response =
    await api.get<ApiResponse<{ user: AuthUser; shop: AuthShop | null }>>("/auth/me");
  return response.data.data;
}

export async function requestPasswordReset(email: string) {
  const response = await api.post<ApiResponse<{ message: string; devResetToken?: string }>>(
    "/auth/forgot-password",
    { email },
  );
  return response.data;
}

export async function resetAccountPassword(token: string, password: string) {
  const response = await api.post<ApiResponse<{ message: string }>>("/auth/reset-password", {
    token,
    password,
  });
  return response.data;
}

export async function changeAccountPassword(payload: {
  currentPassword: string;
  newPassword: string;
}) {
  const response = await api.post<ApiResponse<{ message: string }>>(
    "/auth/change-password",
    payload,
  );
  return response.data;
}

export async function refreshSessionToken() {
  const accessToken = await refreshAccessToken(apiBaseUrl);
  if (!accessToken) {
    throw new Error("Session expired");
  }
  return { accessToken, user: null as AuthUser | null };
}

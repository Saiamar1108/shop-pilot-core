import type { AuthUser } from "@/lib/auth-store";

// Remembered here so that a locked shop never flashes on screen while the server is asked,
// and stays locked if it cannot be. The PIN itself is only ever checked by the server.
const KEY = "sp_lock";
type Kept = { userId: string; autoLockTimeout?: string };

function read(): Kept | null {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return typeof kept?.userId === "string" ? kept : null;
  } catch {
    return null;
  }
}

export function rememberLock(
  user: Pick<AuthUser, "id" | "dashboardLockEnabled" | "autoLockTimeout">,
) {
  if (user.dashboardLockEnabled) {
    const kept: Kept = { userId: user.id, autoLockTimeout: user.autoLockTimeout };
    localStorage.setItem(KEY, JSON.stringify(kept));
  } else if (read()?.userId === user.id) {
    localStorage.removeItem(KEY);
  }
}

export function withLock<User extends Pick<AuthUser, "id" | "dashboardLockEnabled">>(
  user: User,
): User {
  const kept = read();
  if (user.dashboardLockEnabled !== undefined || kept?.userId !== user.id) return user;
  return { ...user, dashboardLockEnabled: true, autoLockTimeout: kept.autoLockTimeout };
}

/** Known before the server answers, so a locked shop never flashes on screen. */
export const startsLocked = () =>
  read() !== null && localStorage.getItem("sp_dashboard_unlocked") !== "true";

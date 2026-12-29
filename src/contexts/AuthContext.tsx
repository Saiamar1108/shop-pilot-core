import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  fetchCurrentSession,
  loginAccount,
  logoutAccount,
  refreshSessionToken,
  registerAccount,
} from "@/lib/auth-api";
import {
  getAccessToken,
  sessionIsOver,
  setAccessToken,
  type AuthShop,
  type AuthUser,
} from "@/lib/auth-store";
import { api } from "@/lib/api";
import { rememberLock, startsLocked, withLock } from "@/lib/device-lock";

type AuthContextValue = {
  user: AuthUser | null;
  shop: AuthShop | null;
  loading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string, rememberMe?: boolean) => Promise<void>;
  register: (payload: {
    name: string;
    email: string;
    password: string;
    shopName?: string;
    rememberMe?: boolean;
  }) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;

  isLocked: boolean;
  lockDashboard: () => void;
  unlockDashboard: (pin: string) => Promise<boolean>;
  updateUserFields: (fields: Partial<AuthUser>) => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [shop, setShop] = useState<AuthShop | null>(null);
  const [loading, setLoading] = useState(true);

  const setSignedIn = useCallback((next: AuthUser) => {
    const known = withLock(next);
    rememberLock(known);
    setUser(known);
  }, []);

  const restoreSession = useCallback(async () => {
    try {
      let token = getAccessToken();
      if (!token) {
        try {
          const refreshed = await refreshSessionToken();
          token = refreshed.accessToken;
          if (refreshed.user) setUser(refreshed.user);
        } catch {
          setAccessToken(null);
          setUser(null);
          setShop(null);
          return;
        }
      }

      if (!token) return;
      const session = await fetchCurrentSession();
      setSignedIn(session.user);
      setShop(session.shop);
      if (session.shop?.currency) {
        localStorage.setItem("sp_currency", session.shop.currency);
      }
    } catch (error) {
      if (!sessionIsOver(error)) return; // keep working with what is already here
      setAccessToken(null);
      setUser(null);
      setShop(null);
    }
  }, [setSignedIn]);

  useEffect(() => {
    void restoreSession().finally(() => setLoading(false));
  }, [restoreSession]);

  const login = useCallback(
    async (email: string, password: string, rememberMe = false) => {
      const session = await loginAccount({ email, password, rememberMe });
      setSignedIn(session.user);
      setShop(session.shop);
      if (session.shop?.currency) {
        localStorage.setItem("sp_currency", session.shop.currency);
      }
      const startPage = localStorage.getItem("sp_start_page") || "/dashboard";
      void navigate({ to: startPage as any });
    },
    [navigate, setSignedIn],
  );

  const register = useCallback(
    async (payload: {
      name: string;
      email: string;
      password: string;
      shopName?: string;
      rememberMe?: boolean;
    }) => {
      const session = await registerAccount(payload);
      setSignedIn(session.user);
      setShop(session.shop);
      if (session.shop?.currency) {
        localStorage.setItem("sp_currency", session.shop.currency);
      }
      const startPage = localStorage.getItem("sp_start_page") || "/dashboard";
      void navigate({ to: startPage as any });
    },
    [navigate, setSignedIn],
  );

  const logout = useCallback(async () => {
    await logoutAccount();
    setUser(null);
    setShop(null);
    localStorage.removeItem("sp_dashboard_unlocked");
    localStorage.removeItem("sp_last_activity");
    setIsLocked(false);
  }, []);

  const [isLocked, setIsLocked] = useState(startsLocked);

  const lockDashboard = useCallback(() => {
    localStorage.setItem("sp_dashboard_unlocked", "false");
    setIsLocked(true);
    void navigate({ to: "/shopilot-lock" as any });
  }, [navigate]);

  const updateUserFields = useCallback((fields: Partial<AuthUser>) => {
    setUser((prev) => {
      if (!prev) return null;
      const next = { ...prev, ...fields };
      rememberLock(next);
      return next;
    });
  }, []);

  const unlockDashboard = useCallback(
    async (pin: string): Promise<boolean> => {
      try {
        const res = await api.post("/auth/lock/verify", { pin });
        if (res.data?.success) {
          localStorage.setItem("sp_dashboard_unlocked", "true");
          localStorage.setItem("sp_last_activity", Date.now().toString());
          setIsLocked(false);
          const startPage = localStorage.getItem("sp_start_page") || "/dashboard";
          void navigate({ to: startPage as any });
          return true;
        }
      } catch (err: any) {
        if (err.response?.status === 400 && /not enabled/.test(err.response.data?.message ?? "")) {
          updateUserFields({ dashboardLockEnabled: false }); // turned off on another device
          void navigate({ to: "/dashboard" });
          return true;
        }
        throw new Error(err.response?.data?.message || "Incorrect PIN");
      }
      return false;
    },
    [navigate, updateUserFields],
  );

  useEffect(() => {
    if (!user) return; // not known yet
    if (user.dashboardLockEnabled) {
      const unlocked = localStorage.getItem("sp_dashboard_unlocked") === "true";
      if (!unlocked) {
        setIsLocked(true);
      }
    } else {
      setIsLocked(false);
    }
  }, [user]);

  // Synchronize lock state & activity across tabs in real-time
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === "sp_dashboard_unlocked") {
        const isUnlocked = e.newValue === "true";
        if (user?.dashboardLockEnabled) {
          setIsLocked(!isUnlocked);
          if (!isUnlocked) {
            void navigate({ to: "/shopilot-lock" as any });
          }
        }
      }
    };
    window.addEventListener("storage", handleStorageChange);
    return () => window.removeEventListener("storage", handleStorageChange);
  }, [user, navigate]);

  // Auto Lock timer with multi-tab synchronizing activity support
  useEffect(() => {
    if (!user?.dashboardLockEnabled || isLocked) return;

    const timeoutStr = user.autoLockTimeout || "never";
    if (timeoutStr === "never" || timeoutStr === "immediately") return;

    const minutes = parseInt(timeoutStr, 10);
    if (isNaN(minutes)) return;
    const timeoutMs = minutes * 60 * 1000;

    let timer: NodeJS.Timeout;
    let interval: NodeJS.Timeout;

    const resetTimer = () => {
      localStorage.setItem("sp_last_activity", Date.now().toString());
      clearTimeout(timer);
      timer = setTimeout(() => {
        lockDashboard();
      }, timeoutMs);
    };

    const activityEvents = ["mousemove", "mousedown", "keydown", "scroll", "touchstart"];
    const onUserActivity = () => {
      resetTimer();
    };

    activityEvents.forEach((event) => window.addEventListener(event, onUserActivity));

    interval = setInterval(() => {
      const lastActivityStr = localStorage.getItem("sp_last_activity");
      if (lastActivityStr) {
        const lastActivity = parseInt(lastActivityStr, 10);
        const elapsed = Date.now() - lastActivity;
        if (elapsed >= timeoutMs) {
          lockDashboard();
        }
      }
    }, 2000);

    const onStorageChange = (e: StorageEvent) => {
      if (e.key === "sp_last_activity") {
        clearTimeout(timer);
        timer = setTimeout(() => {
          lockDashboard();
        }, timeoutMs);
      }
    };
    window.addEventListener("storage", onStorageChange);

    resetTimer();

    return () => {
      clearTimeout(timer);
      clearInterval(interval);
      activityEvents.forEach((event) => window.removeEventListener(event, onUserActivity));
      window.removeEventListener("storage", onStorageChange);
    };
  }, [user, isLocked, lockDashboard]);

  const value = useMemo(
    () => ({
      user,
      shop,
      loading,
      isAuthenticated: Boolean(user && getAccessToken()),
      login,
      register,
      logout,
      refresh: restoreSession,
      isLocked,
      lockDashboard,
      unlockDashboard,
      updateUserFields,
    }),
    [
      user,
      shop,
      loading,
      login,
      register,
      logout,
      restoreSession,
      isLocked,
      lockDashboard,
      unlockDashboard,
      updateUserFields,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}

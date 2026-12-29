import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { MotionConfig, motion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  Bell,
  Bot,
  CheckCheck,
  ClipboardList,
  FileText,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Menu,
  Moon,
  Package,
  Receipt,
  RotateCcw,
  Settings,
  Sun,
  Truck,
  Users,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import {
  clearNotifications,
  getNotifications,
  markNotificationRead,
  resetDemoShop,
  type NotificationItem,
} from "@/lib/api";
import { subscribeToCache } from "@/lib/apiCache";
import { DATA_REFRESH_EVENT } from "@/lib/live-refresh";
import { clearDraft } from "@/lib/bill-storage";
import { forgetReminders } from "@/lib/reminders";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

type NavItem = { to: string; label: string; icon: LucideIcon };

// Grouped by what the owner is doing: selling at the counter, handling stock,
// or looking at how the business is going.
const navGroups: Array<{ label?: string; items: NavItem[] }> = [
  { items: [{ to: "/dashboard", label: "Overview", icon: LayoutDashboard }] },
  {
    label: "Sell",
    items: [
      { to: "/billing", label: "Billing", icon: Receipt },
      { to: "/invoices", label: "Invoices", icon: FileText },
      { to: "/customers", label: "Customers", icon: Users },
    ],
  },
  {
    label: "Stock",
    items: [
      { to: "/inventory", label: "Inventory", icon: Package },
      { to: "/purchase-orders", label: "Purchase orders", icon: ClipboardList },
      { to: "/suppliers", label: "Suppliers", icon: Truck },
    ],
  },
  {
    label: "Business",
    items: [
      { to: "/analytics", label: "Analytics", icon: BarChart3 },
      { to: "/assistant", label: "AI assistant", icon: Bot },
      { to: "/settings", label: "Settings", icon: Settings },
    ],
  },
];

const mobileTabs: NavItem[] = [
  { to: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { to: "/billing", label: "Billing", icon: Receipt },
  { to: "/invoices", label: "Invoices", icon: FileText },
  { to: "/inventory", label: "Inventory", icon: Package },
];

const DEMO_EMAIL = "demo@shoppilot.ai";

export function DashboardLayout({
  children,
  title,
  fill = false,
}: {
  children: React.ReactNode;
  title?: string;
  /** The page takes exactly the screen, with its own scrolling and its keys at the bottom. */
  fill?: boolean;
}) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const { user, shop, logout, isLocked, lockDashboard } = useAuth();
  const { toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const unreadLabel = useMemo(
    () => (unreadCount > 99 ? "99+" : String(unreadCount)),
    [unreadCount],
  );
  const isActive = (to: string) => pathname === to || pathname.startsWith(`${to}/`);

  useEffect(() => {
    if (isLocked && pathname !== "/shopilot-lock") {
      void navigate({ to: "/shopilot-lock" as any });
    }
  }, [isLocked, pathname, navigate]);

  useEffect(() => {
    if (!menuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [menuOpen]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const data = await getNotifications();
        if (!active) return;
        setNotifications(data.notifications);
        setUnreadCount(data.unreadCount);
      } catch (err) {
        console.error("Failed to load notifications:", err);
      }
    };
    const reload = () => void load();

    reload();
    const interval = setInterval(reload, 30000);
    const unsubscribe = subscribeToCache("notifications", reload);
    window.addEventListener(DATA_REFRESH_EVENT, reload);

    return () => {
      active = false;
      clearInterval(interval);
      unsubscribe();
      window.removeEventListener(DATA_REFRESH_EVENT, reload);
    };
  }, []);

  const markRead = async (id: string) => {
    await markNotificationRead(id);
    const data = await getNotifications();
    setNotifications(data.notifications);
    setUnreadCount(data.unreadCount);
  };

  const resetDemo = async () => {
    setResetting(true);
    try {
      await resetDemoShop();
      clearDraft();
      forgetReminders();
      window.location.reload();
    } catch {
      setResetting(false);
      toast.error("The demo shop was not reset. Check the connection and try again.");
    }
  };

  const markAllRead = async () => {
    await clearNotifications();
    const data = await getNotifications();
    setNotifications(data.notifications);
    setUnreadCount(data.unreadCount);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-screen w-full bg-background">
        <a
          href="#main"
          className="sr-only z-50 rounded-md bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
        >
          Skip to content
        </a>

        <aside
          className={cn(
            "fixed left-0 top-0 z-50 h-dvh w-64 shrink-0 border-r border-sidebar-border bg-sidebar transition-[translate,visibility] duration-200 lg:visible lg:sticky lg:z-10 lg:w-60 lg:translate-x-0",
            menuOpen ? "visible translate-x-0" : "invisible -translate-x-full",
          )}
        >
          <div className="flex h-full flex-col">
            <div className="flex h-16 shrink-0 items-center justify-between px-5">
              <Link to="/" className="flex items-center gap-2.5">
                <span className="grid h-8 w-8 place-items-center rounded-md bg-primary text-primary-foreground">
                  <Zap className="h-4 w-4" fill="currentColor" aria-hidden />
                </span>
                <span className="font-display text-base font-semibold">ShopPilot AI</span>
              </Link>
              <Button
                variant="ghost"
                size="icon"
                className="lg:hidden"
                onClick={() => setMenuOpen(false)}
                aria-label="Close menu"
              >
                <X />
              </Button>
            </div>

            <nav aria-label="Main" className="flex-1 space-y-4 overflow-y-auto px-3 py-2">
              {navGroups.map((group, index) => (
                <div key={group.label ?? index}>
                  {group.label && (
                    <div className="px-3 pb-1 text-xs text-muted-foreground">{group.label}</div>
                  )}
                  {group.items.map((item) => {
                    const active = isActive(item.to);
                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        id={`tour-nav-${item.to.replace("/", "")}`}
                        aria-current={active ? "page" : undefined}
                        onClick={() => setMenuOpen(false)}
                        className={cn(
                          "relative isolate flex h-11 items-center gap-3 rounded-md px-3 text-sm transition-colors lg:h-9",
                          active
                            ? "font-medium text-foreground"
                            : "text-sidebar-foreground hover:bg-secondary/60 hover:text-foreground",
                        )}
                      >
                        {active && (
                          <motion.span
                            layoutId="nav-here"
                            className="absolute inset-0 -z-10 rounded-md bg-accent"
                            transition={{ type: "spring", stiffness: 520, damping: 42 }}
                          />
                        )}
                        <item.icon className="h-[18px] w-[18px] shrink-0" aria-hidden />
                        {item.label}
                      </Link>
                    );
                  })}
                </div>
              ))}
            </nav>

            <div className="shrink-0 border-t border-sidebar-border p-3">
              <div className="flex items-center gap-2.5 px-2 pb-2">
                <Avatar className="h-9 w-9 shrink-0">
                  {user?.imageDataUrl ? (
                    <img src={user.imageDataUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <AvatarFallback className="bg-secondary text-sm font-medium">
                      {(user?.name || "SP")
                        .split(" ")
                        .map((part) => part[0])
                        .join("")
                        .slice(0, 2)
                        .toUpperCase()}
                    </AvatarFallback>
                  )}
                </Avatar>
                <div className="min-w-0 flex-1 leading-tight">
                  <div className="truncate text-sm font-medium">{shop?.name || "Your shop"}</div>
                  <div className="truncate text-xs text-muted-foreground">{user?.name}</div>
                </div>
              </div>
              {user?.dashboardLockEnabled && (
                <Button
                  variant="ghost"
                  className="w-full justify-start px-3 font-normal"
                  onClick={lockDashboard}
                >
                  <Lock /> Lock dashboard
                </Button>
              )}
              {user?.email === DEMO_EMAIL && (
                <Button
                  variant="ghost"
                  className="w-full justify-start px-3 font-normal"
                  disabled={resetting}
                  onClick={() => void resetDemo()}
                >
                  <RotateCcw /> {resetting ? "Resetting…" : "Reset demo shop"}
                </Button>
              )}
              <Button
                variant="ghost"
                className="w-full justify-start px-3 font-normal"
                onClick={() => {
                  void logout().then(() => navigate({ to: "/login" }));
                }}
              >
                <LogOut /> Log out
              </Button>
            </div>
          </div>
        </aside>

        {menuOpen && (
          <div
            className="fixed inset-0 z-40 bg-black/40 lg:hidden"
            onClick={() => setMenuOpen(false)}
            aria-hidden
          />
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 border-b border-border bg-background">
            <div className="mx-auto flex h-14 w-full max-w-[1400px] items-center gap-3 px-4 md:h-16 md:px-6">
              <h1 className="truncate text-lg font-semibold md:text-xl">{title ?? "Overview"}</h1>
              {user?.email === DEMO_EMAIL && (
                <span
                  className={cn(
                    "shrink-0 rounded-full bg-secondary px-2 py-0.5 text-xs text-muted-foreground",
                    !isActive("/billing") && "max-sm:hidden",
                  )}
                  title="You are looking at sample business data"
                >
                  Demo data
                </span>
              )}
              <div className="ml-auto flex shrink-0 items-center gap-1">
                {!isActive("/billing") && (
                  <Button asChild className="mr-1 px-3">
                    <Link to="/billing" id="tour-new-invoice">
                      <Receipt aria-hidden />
                      <span className={title && title.length > 12 ? "max-sm:sr-only" : undefined}>
                        New bill
                      </span>
                    </Link>
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={toggleTheme}
                  aria-label="Switch between light and dark"
                >
                  <Moon className="dark:hidden" />
                  <Sun className="hidden dark:block" />
                </Button>
                <Popover open={notifOpen} onOpenChange={setNotifOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="relative"
                      aria-label={
                        unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"
                      }
                    >
                      <Bell />
                      {unreadCount > 0 && (
                        <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-key px-1 text-[11px] font-medium leading-none text-key-foreground">
                          {unreadLabel}
                        </span>
                      )}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-[min(22rem,calc(100vw-2rem))] p-0">
                    <div className="flex items-center justify-between border-b px-4 py-2">
                      <h2 className="text-base font-semibold">Notifications</h2>
                      {unreadCount > 0 && (
                        <Button size="sm" variant="ghost" onClick={() => void markAllRead()}>
                          <CheckCheck /> Mark all read
                        </Button>
                      )}
                    </div>
                    <div className="max-h-96 overflow-y-auto">
                      {notifications.length === 0 ? (
                        <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                          Nothing new. Low stock and unpaid invoices will show up here.
                        </p>
                      ) : (
                        notifications.map((item) => (
                          <button
                            type="button"
                            key={item.id}
                            className="flex w-full gap-3 border-b px-4 py-3 text-left last:border-0 hover:bg-muted"
                            onClick={() => void markRead(item.id)}
                          >
                            <span
                              className={cn(
                                "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                                !item.read && "bg-key",
                              )}
                              aria-hidden
                            />
                            <span className="min-w-0">
                              <span className={cn("block text-sm", !item.read && "font-medium")}>
                                {item.message}
                                {!item.read && <span className="sr-only"> (unread)</span>}
                              </span>
                              <span className="mt-0.5 block text-xs text-muted-foreground">
                                {new Date(item.createdAt).toLocaleString("en-IN", {
                                  day: "numeric",
                                  month: "short",
                                  hour: "numeric",
                                  minute: "2-digit",
                                })}
                              </span>
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  </PopoverContent>
                </Popover>
              </div>
            </div>
          </header>

          <main
            id="main"
            className={cn(
              "mx-auto w-full max-w-[1400px] flex-1",
              fill
                ? "h-[calc(100dvh-7rem-env(safe-area-inset-bottom))] min-h-[26rem] flex-none md:h-[calc(100dvh-7.5rem-env(safe-area-inset-bottom))] lg:h-[calc(100dvh-4rem)]"
                : "px-4 pb-24 pt-4 md:px-6 md:pt-6 lg:pb-10",
            )}
          >
            {isLocked ? (
              <div className="flex h-[50vh] items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Locking" />
              </div>
            ) : (
              children
            )}
          </main>
        </div>

        <nav
          aria-label="Quick"
          className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-border bg-background pb-[env(safe-area-inset-bottom)] lg:hidden"
        >
          {mobileTabs.map((item) => {
            const active = isActive(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex h-14 flex-col items-center justify-center gap-0.5 text-xs transition-transform active:scale-95",
                  active ? "font-medium text-foreground" : "text-muted-foreground",
                )}
              >
                {active && (
                  <motion.span
                    layoutId="tab-here"
                    className="absolute inset-x-5 top-0 h-0.5 rounded-full bg-foreground"
                    transition={{ type: "spring", stiffness: 520, damping: 42 }}
                  />
                )}
                <item.icon className="h-5 w-5" aria-hidden />
                {item.label}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-expanded={menuOpen}
            className="flex h-14 flex-col items-center justify-center gap-0.5 text-xs text-muted-foreground"
          >
            <Menu className="h-5 w-5" aria-hidden />
            More
          </button>
        </nav>
      </div>
    </MotionConfig>
  );
}

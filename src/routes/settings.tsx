import { createFileRoute } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { CopySection } from "@/components/settings/CopySection";
import { LookSection, type Look } from "@/components/settings/LookSection";
import { LockSection, PasswordSection } from "@/components/settings/SafetySection";
import { Section } from "@/components/settings/parts";
import { ShopSection, type ShopForm } from "@/components/settings/ShopSection";
import { YouSection, type YouForm } from "@/components/settings/YouSection";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { getSettings } from "@/lib/api";
import { requireAuth } from "@/lib/auth-guard";
import { DEMO } from "@/lib/demo";
import { cn } from "@/lib/utils";

const PARTS = [
  { id: "shop", label: "Shop" },
  { id: "you", label: "You" },
  { id: "look", label: "Look" },
  { id: "safety", label: "Lock and password" },
  { id: "copies", label: "Copies" },
] as const;
type Part = (typeof PARTS)[number]["id"];

export const Route = createFileRoute("/settings")({
  ssr: false, // the session lives in the browser, so the server cannot check it
  beforeLoad: requireAuth,
  // ?part=look opens that part, and keeps it open on a refresh
  validateSearch: (search: Record<string, unknown>): { part?: Part } => {
    const part = PARTS.find((item) => item.id === search.part)?.id;
    return part ? { part } : {};
  },
  head: () => ({ meta: [{ title: "Settings — ShopPilot AI" }] }),
  component: SettingsPage,
});

type Loaded = {
  profile: YouForm & { hasPassword: boolean };
  business: ShopForm;
  preferences: Look;
  // Everything the server sent, so that saving one part never clears the rest.
  sent: {
    profile: Record<string, unknown>;
    business: Record<string, unknown>;
    preferences: Record<string, unknown>;
  };
};

const text = (value: unknown, otherwise = "") => (value ? String(value) : otherwise);

function SettingsPage() {
  const { part = "shop" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { refresh, user } = useAuth();
  const isDemo = user?.email === DEMO.email;
  const [data, setData] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const { profile, business, branding, preferences } = await getSettings();
      setData({
        profile: {
          fullName: text(profile?.fullName),
          email: text(profile?.email),
          phone: text(profile?.phone),
          imageDataUrl: text(profile?.imageDataUrl),
          hasPassword: Boolean(profile?.hasPassword),
        },
        business: {
          storeName: text(business?.storeName),
          phone: text(business?.phone),
          upiId: text(business?.upiId),
          gstNumber: text(business?.gstNumber),
          address: text(business?.address),
          city: text(business?.city),
          state: text(business?.state),
          pincode: text(business?.pincode),
          email: text(business?.email),
          category: text(business?.category),
          logoDataUrl: text(business?.logoDataUrl),
          invoicePrefix: text(branding?.invoicePrefix),
        },
        preferences: {
          theme: text(preferences?.theme, "system"),
          currency: text(preferences?.currency, "INR"),
          dateFormat: text(preferences?.dateFormat, "DD/MM/YYYY"),
          numberFormat: text(preferences?.numberFormat, "en-IN"),
          startPage: text(preferences?.startPage, "/dashboard"),
        },
        sent: { profile, business, preferences },
      });
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => void load(), [load]);

  const keep = (change: Partial<Loaded>) => {
    setData((current) => current && { ...current, ...change });
    void refresh(); // the shop's name and photo are shown around the page
  };

  return (
    <DashboardLayout title="Settings">
      <div className="grid items-start gap-5 md:grid-cols-[11rem_minmax(0,1fr)] md:gap-8">
        <nav
          aria-label="Settings"
          className="-mx-4 flex gap-1 overflow-x-auto px-4 [scrollbar-width:none] md:sticky md:top-20 md:mx-0 md:flex-col md:px-0"
        >
          {PARTS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-current={part === item.id ? "page" : undefined}
              onClick={() => void navigate({ search: { part: item.id }, replace: true })}
              className={cn(
                "relative isolate h-11 shrink-0 rounded-md px-3 text-left text-sm transition-colors",
                part === item.id ? "font-medium" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {part === item.id && (
                <motion.span
                  layoutId="settings-here"
                  aria-hidden
                  className="absolute inset-0 -z-10 rounded-md bg-accent"
                  transition={{ type: "spring", stiffness: 520, damping: 42 }}
                />
              )}
              {item.label}
            </button>
          ))}
        </nav>

        {!data ? (
          failed ? (
            <div role="alert" className="glass-card rounded-xl p-6 text-center">
              <h2 className="text-lg font-semibold">Your settings did not load</h2>
              <p className="mt-1 text-muted-foreground">Check the connection, then try again.</p>
              <Button className="mt-4 h-11 px-6" onClick={() => void load()}>
                Try again
              </Button>
            </div>
          ) : (
            <div role="status">
              <span className="sr-only">Loading your settings…</span>
              <Skeleton className="h-96 rounded-xl" />
            </div>
          )
        ) : (
          <motion.div
            key={part}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            className="min-w-0 space-y-4"
          >
            {part === "shop" && (
              <ShopSection
                saved={data.business}
                kept={data.sent.business}
                onSaved={(business) => keep({ business })}
              />
            )}
            {part === "you" && (
              <YouSection
                saved={{
                  fullName: data.profile.fullName,
                  email: data.profile.email,
                  phone: data.profile.phone,
                  imageDataUrl: data.profile.imageDataUrl,
                }}
                kept={data.sent.profile}
                shared={isDemo}
                onSaved={(you) => keep({ profile: { ...data.profile, ...you } })}
              />
            )}
            {part === "look" && (
              <LookSection
                saved={data.preferences}
                kept={data.sent.preferences}
                onSaved={(preferences) => keep({ preferences })}
              />
            )}
            {part === "safety" && isDemo && (
              <Section
                title="Lock and password"
                about="This demo shop is shared by everyone who tries it, so it has no PIN and its password stays the same. In your own shop you can set both here."
              />
            )}
            {part === "safety" && !isDemo && (
              <>
                <LockSection />
                <PasswordSection
                  hasPassword={data.profile.hasPassword}
                  onSaved={() => keep({ profile: { ...data.profile, hasPassword: true } })}
                />
              </>
            )}
            {part === "copies" && <CopySection />}
          </motion.div>
        )}
      </div>
    </DashboardLayout>
  );
}

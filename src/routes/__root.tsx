import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { useEffect, type ReactNode, lazy, Suspense } from "react";

const OnboardingFlow = lazy(() => import("@/components/onboarding/OnboardingFlow"));

import plexSans from "../assets/fonts/plex-sans-latin.woff2?url";
import plexRupee from "../assets/fonts/plex-sans-latin-ext.woff2?url";
import appCss from "../styles.css?url";
import { reportShopPilotError } from "../lib/error-reporting";
import { Toaster } from "sonner";
import { AuthProvider } from "../contexts/AuthContext";
import { ThemeProvider } from "../contexts/ThemeContext";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportShopPilotError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, interactive-widget=resizes-content" },
      { title: "ShopPilot AI — Run Your Business Smarter with AI" },
      {
        name: "description",
        content:
          "AI-powered business assistant for small shops and SMEs. Automate billing, inventory, customer support, analytics, and voice orders.",
      },
      { property: "og:title", content: "ShopPilot AI" },
      { property: "og:description", content: "Run your business smarter with AI." },
      { property: "og:type", content: "website" },
      { name: "theme-color", content: "#ffffff", media: "(prefers-color-scheme: light)" },
      { name: "theme-color", content: "#111113", media: "(prefers-color-scheme: dark)" },
      { name: "apple-mobile-web-app-title", content: "ShopPilot AI" },
    ],
    links: [
      // needed by every screen
      ...[plexSans, plexRupee].map((href) => ({
        rel: "preload",
        href,
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous" as const,
      })),
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "icon", href: "/icon-32.png", type: "image/png", sizes: "32x32" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  // Shows a page of our own when there is no internet. Not needed for anything else.
  useEffect(() => {
    if (import.meta.env.PROD && "serviceWorker" in navigator && location.protocol !== "file:") {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined" && !(window as any).__date_patched) {
      (window as any).__date_patched = true;
      const originalToLocaleDateString = Date.prototype.toLocaleDateString;
      Date.prototype.toLocaleDateString = function (locales, options) {
        const dateFormat = localStorage.getItem("sp_date_format") || "DD/MM/YYYY";
        if (!options) {
          const day = String(this.getDate()).padStart(2, "0");
          const month = String(this.getMonth() + 1).padStart(2, "0");
          const year = this.getFullYear();
          if (dateFormat === "MM/DD/YYYY") {
            return `${month}/${day}/${year}`;
          }
          if (dateFormat === "YYYY-MM-DD") {
            return `${year}-${month}-${day}`;
          }
          return `${day}/${month}/${year}`;
        }
        return originalToLocaleDateString.call(this, locales || "en-IN", options);
      };
    }
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <Outlet />
          <Toaster position="top-center" />
          <Suspense fallback={null}>
            <OnboardingFlow />
          </Suspense>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

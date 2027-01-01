import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { KEEP_INSTALL_OFFER, useInstall } from "@/hooks/use-install";
import { qrPath } from "@/lib/invoice/qr";
import { PLANE } from "@/lib/logo-shape";

const TITLE = "Install ShopPilot AI on your phone";
const SITE = "https://shop-pilot-core.vercel.app";

export const Route = createFileRoute("/install")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: "Put ShopPilot AI on your phone. No app store needed." },
    ],
    scripts: [{ children: KEEP_INSTALL_OFFER }],
  }),
  component: InstallPage,
});

const STEPS = {
  android: [
    "Tap the three dots at the top right of Chrome.",
    "Tap “Add to Home screen” or “Install app”.",
    "Tap “Install”.",
  ],
  iphone: [
    "Tap the Share button, the square with an arrow.",
    "Tap “Add to Home Screen”.",
    "Tap “Add”.",
  ],
};

function InstallPage() {
  const { device, canInstall, install, installed, inside } = useInstall();
  const done = installed || inside;
  const steps = device === "iphone" ? STEPS.iphone : STEPS.android;

  return (
    <main className="min-h-dvh bg-[#18181b] text-white">
      <div className="mx-auto grid min-h-dvh max-w-5xl items-center gap-14 px-5 py-10 md:px-8 lg:grid-cols-[1fr_20rem]">
        <div>
          <AppIcon />
          <h1 className="mt-7 max-w-lg text-[2.6rem] font-semibold leading-none tracking-[-0.03em] md:text-6xl">
            {done ? "ShopPilot AI is installed" : "Install ShopPilot AI"}
          </h1>
          <p className="mt-4 max-w-md text-lg text-white/75">
            {inside
              ? "You are using it now."
              : installed
                ? "Look for its icon on your phone. It can take a few seconds to appear."
                : "It gets its own icon and opens full screen, like any other app. No app store needed."}
          </p>

          {!done && canInstall && (
            <Button
              className="mt-8 h-14 w-full bg-[#ff7a3d] px-8 text-lg font-semibold text-[#1c0a02] hover:bg-[#ff8d58] sm:w-auto"
              onClick={() => void install()}
            >
              Install
            </Button>
          )}

          {!done && !canInstall && device === "webview" && (
            <div className="mt-8">
              <p className="max-w-md">
                This page is open inside another app. Open it in Chrome first.
              </p>
              <Button
                className="mt-4 h-14 w-full bg-[#ff7a3d] px-8 text-lg font-semibold text-[#1c0a02] hover:bg-[#ff8d58] sm:w-auto"
                asChild
              >
                <a
                  href={`intent://${SITE.slice(8)}/install#Intent;scheme=https;package=com.android.chrome;end`}
                >
                  Open in Chrome
                </a>
              </Button>
            </div>
          )}

          {!done && !canInstall && device !== "webview" && (
            <ol className="mt-8 max-w-md lg:hidden">
              {steps.map((step, index) => (
                <li
                  key={step}
                  className="flex gap-4 border-t border-white/20 py-4 text-lg leading-snug"
                >
                  <span className="w-5 shrink-0 font-semibold text-[#ff7a3d]">{index + 1}</span>
                  {step}
                </li>
              ))}
            </ol>
          )}
          {!done && device === "computer" && !canInstall && (
            <p className="mt-8 hidden max-w-md text-lg lg:block">
              Scan the code with your phone’s camera to install it there.
            </p>
          )}

          <Button
            className={
              done
                ? "mt-8 h-14 bg-[#ff7a3d] px-8 text-lg font-semibold text-[#1c0a02] hover:bg-[#ff8d58]"
                : "mt-6 h-12 border border-white/40 bg-transparent px-6 text-base text-white hover:bg-white/10"
            }
            asChild
          >
            <Link to={done ? "/dashboard" : "/"}>
              {done ? "Open your shop" : "Use it in the browser"}
            </Link>
          </Button>
        </div>
        <div className="hidden lg:block">
          <ScanCode />
        </div>
      </div>
    </main>
  );
}

const AppIcon = () => (
  <span className="grid h-24 w-24 place-items-center rounded-[1.4rem] bg-white">
    <svg viewBox="0 0 48 48" aria-hidden className="h-14 w-14">
      <path d={PLANE.left} fill="#18181b" />
      <path d={PLANE.right} fill="#c9400b" />
    </svg>
  </span>
);

function ScanCode() {
  const [site, setSite] = useState(SITE);
  useEffect(() => setSite(window.location.origin), []);
  const code = useMemo(() => qrPath(`${site}/install`), [site]);
  return (
    <svg
      role="img"
      aria-label="QR code that opens this page on a phone"
      viewBox={`-3 -3 ${code.size + 6} ${code.size + 6}`}
      shapeRendering="crispEdges"
      className="w-full rounded-2xl bg-white"
    >
      <path d={code.path} fill="#18181b" />
    </svg>
  );
}

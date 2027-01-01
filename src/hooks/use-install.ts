import { useEffect, useState } from "react";

type InstallPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};
type Kept = Window & { __install?: InstallPrompt };

/**
 * Chrome offers to install at a moment of its own choosing, which may be before the page's
 * scripts have arrived. This runs in the page's head, so the offer is not missed.
 */
export const KEEP_INSTALL_OFFER =
  'addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__install=e;dispatchEvent(new Event("installoffer"))})';

export type Device = "android" | "iphone" | "webview" | "computer";

function thisDevice(): Device {
  const agent = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(agent)) return "iphone";
  if (/Android/.test(agent)) {
    // A page opened inside another app, such as a QR scanner, cannot install anything.
    return /; wv\)|FBAN|FBAV|Instagram/.test(agent) ? "webview" : "android";
  }
  return "computer";
}

export function useInstall() {
  const [device, setDevice] = useState<Device>("android");
  const [offer, setOffer] = useState<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(false);
  const [inside, setInside] = useState(false);

  useEffect(() => {
    setDevice(thisDevice());
    setInside(
      window.matchMedia("(display-mode: standalone)").matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true,
    );
    const take = () => setOffer((window as Kept).__install ?? null);
    const done = () => setInstalled(true);
    take();
    window.addEventListener("installoffer", take);
    window.addEventListener("appinstalled", done);
    return () => {
      window.removeEventListener("installoffer", take);
      window.removeEventListener("appinstalled", done);
    };
  }, []);

  const install = async () => {
    if (!offer) return;
    await offer.prompt();
    const { outcome } = await offer.userChoice;
    // Each offer works once. Chrome sends another if the person said no.
    (window as Kept).__install = undefined;
    setOffer(null);
    if (outcome === "accepted") setInstalled(true);
  };

  return { device, canInstall: offer !== null, install, installed, inside };
}

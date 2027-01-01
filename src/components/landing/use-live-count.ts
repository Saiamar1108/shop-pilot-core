import { useEffect, useState } from "react";
import { type LiveCount, readLiveCount } from "@/lib/live-count";

const EVERY_MS = 20_000;

/** Asks again every 20 seconds while the page is being looked at. */
export function useLiveCount() {
  const [count, setCount] = useState<LiveCount | null>(null);
  const [asked, setAsked] = useState(false);

  useEffect(() => {
    let gone = false;
    const ask = async () => {
      if (document.hidden) return;
      const latest = await readLiveCount();
      if (gone) return;
      // A failed check keeps the last real number.
      if (latest) setCount(latest);
      setAsked(true);
    };
    void ask();
    const timer = setInterval(ask, EVERY_MS);
    document.addEventListener("visibilitychange", ask);
    return () => {
      gone = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", ask);
    };
  }, []);

  return { count, asked };
}

export type LiveCounter = ReturnType<typeof useLiveCount>;

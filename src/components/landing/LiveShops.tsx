import { motion, useInView, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import type { LiveCounter } from "@/components/landing/use-live-count";
import { Ticker } from "@/components/kit/Ticker";
import { activeText, shopsText } from "@/lib/live-count";
import { PLANE } from "@/lib/logo-shape";

/** How many shops have joined, straight from the database, and changing while you look. */
export function LiveShops({ live: { count, asked } }: { live: LiveCounter }) {
  const still = useReducedMotion();
  const section = useRef<HTMLElement>(null);
  const seen = useInView(section, { once: true, amount: 0.5 });
  const shops = count?.shops ?? 0;

  // Counts up from zero when it is first seen, then follows the real number.
  const shown = seen || still ? shops : 0;

  // One plane lands for each time the number grows while the page is open.
  const before = useRef<number | null>(null);
  const [landed, setLanded] = useState(0);
  useEffect(() => {
    if (!count) return;
    if (before.current !== null && count.shops > before.current) setLanded((n) => n + 1);
    before.current = count.shops;
  }, [count]);

  return (
    <section
      ref={section}
      aria-labelledby="live"
      className="overflow-hidden bg-[#18181b] text-white"
    >
      <div className="mx-auto max-w-6xl px-4 py-20 md:px-6 md:py-28">
        <h2 id="live" className="text-lg text-white/75">
          Counted live, from our own database
        </h2>
        {count && count.shops > 0 ? (
          <p className="relative mt-4 flex w-fit flex-wrap items-baseline gap-x-5 font-semibold leading-none tracking-[-0.04em]">
            <span className="text-[7rem] text-[#ff7a3d] md:text-[13rem]">
              <Ticker text={shown.toLocaleString("en-IN")} settled />
            </span>
            <span className="text-4xl md:text-7xl">{shopsText(count.shops)}</span>
            {landed > 0 && !still && (
              <motion.svg
                key={landed}
                aria-hidden
                viewBox="0 0 48 48"
                className="absolute left-0 top-0 h-16 w-16 md:h-24 md:w-24"
                initial={{ x: 700, y: 220, opacity: 1, rotate: -60 }}
                animate={{ x: 30, y: -10, opacity: [1, 1, 0], rotate: -80 }}
                transition={{ duration: 1.1, ease: [0.3, 0, 0.2, 1] }}
              >
                <path d={PLANE.left} fill="#fff" />
                <path d={PLANE.right} fill="#ff7a3d" />
              </motion.svg>
            )}
          </p>
        ) : (
          <p className="mt-6 max-w-2xl text-4xl font-semibold leading-tight tracking-[-0.03em] md:text-6xl">
            {count
              ? "Yours could be the first shop"
              : asked
                ? "The live count will be back in a moment"
                : "Counting the shops…"}
          </p>
        )}
        {count && count.activeNow > 0 && (
          <p className="mt-6 flex items-center gap-3 text-lg md:mt-8 md:text-xl">
            <span aria-hidden className="relative flex h-3 w-3 shrink-0">
              <span className="absolute inset-0 animate-ping rounded-full bg-[#ff7a3d]" />
              <span className="relative h-3 w-3 rounded-full bg-[#ff7a3d]" />
            </span>
            {activeText(count.activeNow)}
          </p>
        )}
        <p className="mt-3 max-w-md text-white/75">
          The shared demo shop is not counted as a shop. People trying it are counted as people.
        </p>
      </div>
    </section>
  );
}

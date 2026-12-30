import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { BILL, PLANE, WRITING } from "@/lib/logo-shape";
import { cn } from "@/lib/utils";

const SECONDS = 1.9;
// Unfold, be a bill long enough to read, fold again, then dip and take off.
const TIMES = [0, 0.2, 0.5, 0.76, 1];
const FLIGHT = [0, 0.2, 0.5, 0.76, 0.86, 1];

/**
 * A bill that folds into a paper plane. It plays when it first appears, each time
 * `play` changes, and without stopping while something is loading.
 */
export function Logo({
  className,
  play = 0,
  onFirstSight = false,
  loop = false,
}: {
  className?: string;
  play?: number;
  onFirstSight?: boolean;
  loop?: boolean;
}) {
  const still = useReducedMotion();
  const [seen, setSeen] = useState(false);
  // Starts as the plain logo, which is also what the server sends.
  useEffect(() => setSeen(true), []);
  const moving = seen && !still && (loop || onFirstSight || play > 0);
  const timing = {
    duration: SECONDS,
    times: TIMES,
    ease: "easeInOut" as const,
    ...(loop && { repeat: Infinity, repeatDelay: 0.25 }),
  };
  const fold = (half: "left" | "right") =>
    moving
      ? {
          // Without a starting shape, the first frame has none at all.
          initial: { d: PLANE[half] },
          animate: { d: [PLANE[half], BILL[half], BILL[half], PLANE[half], PLANE[half]] },
          transition: timing,
        }
      : {};
  const writing = moving ? { animate: { opacity: [0, 1, 1, 0, 0] }, transition: timing } : {};

  return (
    <motion.svg
      key={moving ? `play-${play}` : "still"}
      viewBox="0 0 48 48"
      className={cn("h-8 w-8 shrink-0 overflow-visible", className)}
      aria-hidden
      {...(moving && {
        animate: {
          x: ["0%", "0%", "0%", "-7%", "7%", "0%"],
          y: ["0%", "0%", "0%", "7%", "-9%", "0%"],
        },
        transition: { ...timing, times: FLIGHT },
      })}
    >
      <motion.path d={PLANE.left} className="fill-foreground" {...fold("left")} />
      <motion.path d={PLANE.right} className="fill-key" {...fold("right")} />
      <g fill="none" strokeWidth={2.6} strokeLinecap="round">
        <motion.path d={WRITING.left} opacity={0} className="stroke-background" {...writing} />
        <motion.path d={WRITING.right} opacity={0} className="stroke-background" {...writing} />
      </g>
    </motion.svg>
  );
}

/** The logo with the name, playing again whenever someone points at it. */
export function Brand({
  play = 0,
  onFirstSight = false,
  className,
}: {
  play?: number;
  onFirstSight?: boolean;
  className?: string;
}) {
  const [pointed, setPointed] = useState(0);
  const started = useRef(0);
  return (
    <span
      className={cn("inline-flex items-center gap-2.5", className)}
      onPointerEnter={() => {
        // Let it finish: starting over halfway would make it jump.
        if (Date.now() - started.current < SECONDS * 1000) return;
        started.current = Date.now();
        setPointed((count) => count + 1);
      }}
    >
      <Logo onFirstSight={onFirstSight} play={play + pointed} />
      <span className="font-display text-base font-semibold">ShopPilot AI</span>
    </span>
  );
}

import { motion, type MotionValue, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { type ReactNode, useRef } from "react";
import { cn } from "@/lib/utils";

/**
 * Words that go from an outline to solid as they are scrolled to, the way a bill's total
 * does when it is paid.
 */
export function Fills({
  children,
  className,
  outline,
  from = "start 0.92",
  to = "start 0.45",
  progress,
}: {
  children: ReactNode;
  className?: string;
  outline: string;
  from?: `${"start" | "end"} ${number}`;
  to?: `${"start" | "end"} ${number}`;
  /** Follow something else instead of these words' own place on the screen. */
  progress?: MotionValue<number>;
}) {
  const still = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: [from, to] });
  const clipPath = useTransform(
    progress ?? scrollYProgress,
    [0, 1],
    ["inset(-10% 100% -10% 0)", "inset(-10% 0% -10% 0)"],
  );
  return (
    <span ref={ref} className={cn("relative block", className)}>
      <span aria-hidden className={cn("block text-transparent", outline)}>
        {children}
      </span>
      <motion.span className="absolute inset-0 block" style={still ? undefined : { clipPath }}>
        {children}
      </motion.span>
    </span>
  );
}

import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";
import { Fills } from "@/components/landing/Fills";
import { PLANE } from "@/lib/logo-shape";

/** The plane pulls its line across the page and the name behind it turns solid. */
export function Finale() {
  const still = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end end"] });
  const along = useTransform(scrollYProgress, [0.1, 1], [0, 1]);
  const offsetDistance = useTransform(along, (value) => `${value * 100}%`);
  const path = "M-60 200 C120 240 240 30 400 80 S560 250 690 180 S840 110 925 45";

  return (
    <div ref={ref} aria-hidden className="mt-6 select-none md:mt-10">
      <svg viewBox="0 0 1000 250" className="block w-full overflow-visible">
        <motion.path
          d={path}
          fill="none"
          stroke="#fff"
          strokeOpacity={0.45}
          strokeWidth={3}
          style={{ pathLength: still ? 1 : along }}
        />
        <motion.g
          style={{
            offsetPath: `path("${path}")`,
            offsetRotate: "auto",
            offsetDistance: still ? "100%" : offsetDistance,
          }}
        >
          <g transform="rotate(46) scale(2.1) translate(-24 -24)">
            <path d={PLANE.left} fill="#fff" />
            <path d={PLANE.right} fill="#18181b" />
          </g>
        </motion.g>
      </svg>
      <Fills
        progress={along}
        className="mx-auto w-fit whitespace-nowrap pb-[0.12em] text-[15.6vw] font-semibold leading-[0.95] tracking-[-0.05em]"
        outline="[-webkit-text-stroke:1.5px_rgb(255_255_255/0.75)]"
      >
        ShopPilot AI
      </Fills>
    </div>
  );
}

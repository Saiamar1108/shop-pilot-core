import { motion } from "framer-motion";

/** A circle and tick that draw themselves, for the moment something is truly done. */
export function SuccessTick() {
  return (
    <motion.svg
      viewBox="0 0 56 56"
      className="h-14 w-14"
      fill="none"
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      initial={{ scale: 0.8 }}
      animate={{ scale: 1 }}
      transition={{ type: "spring", stiffness: 380, damping: 18 }}
    >
      <circle cx="28" cy="28" r="26" className="fill-foreground" />
      <motion.path
        d="M17.5 28.8l7.2 7.2 14-15.4"
        className="stroke-background"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.26, delay: 0.12, ease: "easeOut" }}
      />
    </motion.svg>
  );
}

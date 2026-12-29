import { motion } from "framer-motion";

/** A tint that fades from a row that just changed, so the eye finds it. */
export const Wash = () => (
  <motion.span
    aria-hidden
    className="pointer-events-none absolute inset-0 -z-10 bg-tint"
    initial={{ opacity: 1 }}
    animate={{ opacity: 0 }}
    transition={{ duration: 0.9, delay: 0.35, ease: "easeOut" }}
  />
);

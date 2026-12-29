import { motion } from "framer-motion";
import type { ReactNode, Ref } from "react";

const spring = { type: "spring", stiffness: 480, damping: 42 } as const;

/** A list row that opens something wherever it is tapped. Buttons inside need `relative`. */
export function OpenRow({
  ref,
  label,
  current,
  group,
  onOpen,
  children,
}: {
  ref?: Ref<HTMLLIElement>;
  label: string;
  /** Marks the row whose details are showing beside the list. */
  current: boolean;
  /** Rows in one list share a group, so the mark slides between them. */
  group: string;
  onOpen: () => void;
  children: ReactNode;
}) {
  return (
    <motion.li
      ref={ref}
      layout="position"
      exit={{ opacity: 0, x: 24, transition: { duration: 0.15 } }}
      transition={spring}
      className="relative isolate flex min-h-16 items-center gap-3 border-b border-border px-3 py-2 max-md:-mx-4 max-md:px-4"
    >
      {current && (
        <motion.span
          layoutId={group}
          aria-hidden
          className="absolute inset-0 -z-10 rounded-lg bg-accent"
          transition={spring}
        />
      )}
      <button
        type="button"
        aria-label={label}
        aria-pressed={current}
        onClick={onOpen}
        className="absolute inset-0 rounded-lg transition-colors hover:bg-foreground/[0.03] active:bg-foreground/[0.06]"
      />
      {children}
    </motion.li>
  );
}

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

/** Text whose digits roll to their new value, like a mechanical counter. */
export function RollingNumber({
  text,
  className,
  settled = false,
}: {
  text: string;
  className?: string;
  /** Show the first value as it is, and roll only when it changes. */
  settled?: boolean;
}) {
  const chars = [...text];

  return (
    <span className={cn("inline-flex whitespace-pre leading-none", className)}>
      <span className="sr-only">{text}</span>
      {chars.map((char, index) => {
        // Counted from the right, so the units digit stays the units digit.
        const place = chars.length - index;
        const digit = DIGITS.indexOf(char);
        if (digit < 0) {
          return (
            <span key={`mark-${place}`} aria-hidden>
              {char}
            </span>
          );
        }
        return (
          <span
            key={place}
            aria-hidden
            className="-mx-[0.04em] inline-block h-[1em] overflow-hidden px-[0.04em]"
          >
            <motion.span
              className="block"
              initial={settled ? false : { y: "0em" }}
              animate={{ y: `${-digit}em` }}
              transition={{ duration: 0.2, ease: "easeOut" }}
            >
              {DIGITS.map((value) => (
                <span key={value} className="block h-[1em]">
                  {value}
                </span>
              ))}
            </motion.span>
          </span>
        );
      })}
    </span>
  );
}

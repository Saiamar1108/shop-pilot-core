import { AnimatePresence, motion } from "framer-motion";
import { RollingNumber } from "@/components/printer/RollingNumber";
import { formatCurrency } from "@/lib/currency";
import { cn } from "@/lib/utils";

/**
 * The money on a receipt. Hollow while it is owed; when it is received, ink rises
 * through it from the bottom.
 */
export function Amount({ value, received }: { value: number; received: boolean }) {
  const text = formatCurrency(value);
  const width = [...text].reduce((sum, char) => sum + (/\d/.test(char) ? 0.53 : 0.4), 0.1);

  return (
    <div className="[container-type:inline-size]">
      <motion.div
        className="figure relative w-fit leading-none"
        style={{ fontSize: `min(5.4rem, ${100 / width}cqw)` }}
        animate={received ? { scale: [1, 1.05, 1] } : { scale: 1 }}
        transition={{ duration: 0.18, delay: received ? 0.3 : 0 }}
      >
        <RollingNumber text={text} className={cn("hollow", received && "select-none")} />
        <AnimatePresence>
          {received && (
            <motion.span
              aria-hidden
              className="absolute inset-0 overflow-hidden"
              initial={{ y: "100%" }}
              animate={{ y: "0%" }}
              transition={{ duration: 0.36, ease: "linear" }}
            >
              <motion.span
                className="solid block"
                initial={{ y: "-100%" }}
                animate={{ y: "0%" }}
                transition={{ duration: 0.36, ease: "linear" }}
              >
                <span className="whitespace-pre">{text}</span>
              </motion.span>
            </motion.span>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}

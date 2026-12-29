import { AnimatePresence, motion } from "framer-motion";
import { useState } from "react";
import { Stepper } from "@/components/kit/Stepper";
import { Ticker } from "@/components/kit/Ticker";
import { Wash } from "@/components/kit/Wash";
import type { BillLine } from "@/lib/bill";
import { formatCurrency } from "@/lib/currency";

const spring = { type: "spring", stiffness: 520, damping: 42 } as const;

/** Seconds between one line of an order landing and the next. */
export const LINE_GAP = 0.09;

export function BillLines({
  lines,
  fresh,
  batch,
  maxQty,
  onQty,
  onPrice,
}: {
  lines: BillLine[];
  /** Products the last order added or changed, in order, and which order that was. */
  fresh: string[];
  batch: number;
  maxQty: (productId: string) => number;
  onQty: (productId: string, qty: number) => void;
  onPrice: (productId: string, price: number) => void;
}) {
  const [pricing, setPricing] = useState<string | null>(null);

  return (
    <ul>
      <AnimatePresence mode="popLayout">
        {lines.map((line) => {
          const order = fresh.indexOf(line.productId);
          return (
            <motion.li
              key={line.productId}
              data-line={line.productId}
              layout="position"
              initial={{ opacity: 0, y: 10 }}
              animate={{
                opacity: 1,
                y: 0,
                transition: { ...spring, delay: Math.max(0, order) * LINE_GAP + 0.1 },
              }}
              exit={{ opacity: 0, x: 24, pointerEvents: "none", transition: { duration: 0.15 } }}
              transition={spring}
              className="relative isolate -mx-4 flex min-h-[3.75rem] items-center gap-2 border-b border-border px-4 py-1.5 md:-mx-5 md:px-5"
            >
              {order >= 0 && <Wash key={batch} />}
              <div className="min-w-0 flex-1">
                <div className="text-[15px] font-medium leading-snug">{line.name}</div>
                {pricing === line.productId ? (
                  <input
                    autoFocus
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="0.01"
                    aria-label={`Price of one ${line.name}`}
                    defaultValue={line.price}
                    onChange={(event) => {
                      const price = event.target.valueAsNumber;
                      if (price >= 0) onPrice(line.productId, price);
                    }}
                    onKeyDown={(event) => event.key === "Enter" && setPricing(null)}
                    onBlur={() => setPricing(null)}
                    className="h-9 w-24 rounded-md border border-input bg-transparent px-2 text-base md:h-7 md:text-sm"
                  />
                ) : (
                  <button
                    type="button"
                    aria-label={`Change the price of ${line.name}, now ${formatCurrency(line.price)} each`}
                    onClick={() => setPricing(line.productId)}
                    className="relative text-sm text-muted-foreground underline decoration-input underline-offset-4 after:absolute after:-inset-x-2 after:-inset-y-3 hover:text-foreground"
                  >
                    {formatCurrency(line.price)} each
                  </button>
                )}
              </div>
              <Stepper
                name={line.name}
                qty={line.qty}
                max={maxQty(line.productId)}
                onChange={(qty) => onQty(line.productId, qty)}
              />
              <span className="flex min-w-16 justify-end text-[15px] font-semibold">
                <Ticker text={formatCurrency(line.qty * line.price)} settled />
              </span>
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ul>
  );
}

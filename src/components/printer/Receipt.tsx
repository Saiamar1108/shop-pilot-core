import { motion, useReducedMotion } from "framer-motion";
import { Minus, Plus, Trash2 } from "lucide-react";
import { useState, type ReactNode, type Ref } from "react";
import { Amount } from "@/components/printer/Amount";
import { RollingNumber } from "@/components/printer/RollingNumber";
import { billTotal, type BillLine } from "@/lib/bill";
import { formatCurrency } from "@/lib/currency";
import { cn } from "@/lib/utils";

export type PaperState = "open" | "saving" | "torn";

// Transforms only. "saving" loosens the paper but keeps it in the slot: it tears
// off when the server has the bill, not before.
const paper = {
  waiting: { y: "-60%", rotate: 0, opacity: 1 },
  open: { y: 0, rotate: 0, opacity: 1, transition: { duration: 0.22, ease: "easeOut" as const } },
  saving: { y: 6, rotate: -0.7, opacity: 1, transition: { duration: 0.12 } },
  torn: {
    y: [6, 46, 26],
    rotate: [-0.7, 3.4, -1.1],
    opacity: 1,
    transition: { duration: 0.52, times: [0, 0.45, 1], ease: "easeOut" as const },
  },
  gone: { y: "70%", rotate: 7, opacity: 0, transition: { duration: 0.2, ease: "easeIn" as const } },
};

/** Seconds until the nth new line starts printing, matching the words flying to it. */
export const printDelay = (order: number) => order * 0.12 + 0.22;

export function Receipt({
  ref,
  state,
  shopName,
  shopDetail,
  customer,
  onPickCustomer,
  number,
  date,
  lines,
  fresh,
  maxQty,
  onChangeLine,
  onRemoveLine,
  received,
  children,
}: {
  /** Lets AnimatePresence lift a finished receipt out of the way of the next one. */
  ref?: Ref<HTMLElement>;
  state: PaperState;
  shopName: string;
  shopDetail?: string;
  customer: string | null;
  onPickCustomer?: () => void;
  number?: string;
  date: string;
  lines: BillLine[];
  /** Products added by the last order, in order: these print now. */
  fresh: string[];
  maxQty: (productId: string) => number;
  onChangeLine?: (productId: string, change: Partial<BillLine>) => void;
  onRemoveLine?: (productId: string) => void;
  received: boolean;
  children?: ReactNode;
}) {
  const still = useReducedMotion();
  const [editing, setEditing] = useState<string | null>(null);
  const editable = state === "open" && onChangeLine && onRemoveLine;

  return (
    <motion.article
      ref={ref}
      aria-label={number ? `Bill ${number}` : "New bill"}
      className="relative mx-auto w-full max-w-[21.5rem] lg:max-w-[24rem] text-paper-ink drop-shadow-[0_10px_10px_rgb(0_0_0/0.22)]"
      style={{ transformOrigin: "50% 0%" }}
      variants={paper}
      initial="waiting"
      animate={state}
      exit="gone"
    >
      <div className="relative bg-paper px-4 pb-1 pt-6">
        <h2 className="text-xl font-bold leading-tight">{shopName}</h2>
        {shopDetail && <p className="text-sm text-paper-muted">{shopDetail}</p>}

        <div className="mt-1 flex min-h-11 items-center justify-between gap-3 text-[15px]">
          {onPickCustomer && state === "open" ? (
            <button
              type="button"
              onClick={onPickCustomer}
              className="-ml-1 min-h-11 truncate px-1 text-left font-semibold underline decoration-dashed underline-offset-4"
            >
              {customer ?? "Choose a customer"}
            </button>
          ) : (
            <span className="truncate font-semibold">{customer}</span>
          )}
          <span className="shrink-0 text-paper-muted">{number ?? date}</span>
        </div>

        <ul className="border-t-2 border-dashed border-paper-ink py-1">
          {lines.map((line) => {
            const order = fresh.indexOf(line.productId);
            const open = editing === line.productId && editable;
            return (
              <li
                key={line.productId}
                data-line={line.productId}
                className="relative overflow-hidden"
              >
                <button
                  type="button"
                  disabled={!editable}
                  aria-expanded={editable ? Boolean(open) : undefined}
                  aria-label={
                    editable
                      ? `${line.qty} ${line.name}, ${formatCurrency(line.qty * line.price)}. Change`
                      : undefined
                  }
                  onClick={() => setEditing(open ? null : line.productId)}
                  className="grid min-h-11 w-full grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-1 text-left text-[17px] font-medium leading-tight"
                >
                  <RollingNumber text={String(line.qty)} className="font-bold" />
                  <span className="py-1">{line.name}</span>
                  <span>{formatCurrency(line.qty * line.price)}</span>
                </button>

                {open && (
                  <div className="flex items-end gap-2 pb-3">
                    <div className="flex">
                      <button
                        type="button"
                        aria-label={`One less ${line.name}`}
                        disabled={line.qty <= 1}
                        onClick={() => onChangeLine(line.productId, { qty: line.qty - 1 })}
                        className="grid h-11 w-11 place-items-center border-2 border-paper-ink disabled:opacity-40"
                      >
                        <Minus className="h-5 w-5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`One more ${line.name}`}
                        disabled={line.qty >= maxQty(line.productId)}
                        onClick={() => onChangeLine(line.productId, { qty: line.qty + 1 })}
                        className="grid h-11 w-11 place-items-center border-2 border-l-0 border-paper-ink disabled:opacity-40"
                      >
                        <Plus className="h-5 w-5" />
                      </button>
                    </div>
                    <label className="min-w-0 flex-1 text-sm text-paper-muted">
                      Price each
                      <input
                        type="number"
                        inputMode="decimal"
                        min={0}
                        step="0.01"
                        defaultValue={line.price}
                        onChange={(event) => {
                          const price = Number(event.target.value);
                          if (price >= 0) onChangeLine(line.productId, { price });
                        }}
                        className="h-11 w-full border-2 border-paper-ink bg-transparent px-2 text-base text-paper-ink"
                      />
                    </label>
                    <button
                      type="button"
                      aria-label={`Remove ${line.name}`}
                      onClick={() => onRemoveLine(line.productId)}
                      className="grid h-11 w-11 place-items-center"
                    >
                      <Trash2 className="h-5 w-5" />
                    </button>
                  </div>
                )}

                {/* The print head: blank paper that slides away as the line prints. */}
                {order >= 0 && !still && (
                  <motion.span
                    key={fresh.join()}
                    aria-hidden
                    className="pointer-events-none absolute inset-0 border-l-4 border-paper-ink bg-paper"
                    initial={{ x: "0%", opacity: 1 }}
                    animate={{ x: "100%", opacity: [1, 1, 0] }}
                    transition={{
                      duration: 0.2,
                      delay: printDelay(order),
                      ease: "linear",
                      times: [0, 0.95, 1],
                    }}
                  />
                )}
              </li>
            );
          })}
          {lines.length === 0 && (
            <li className="py-3 text-[15px] leading-snug text-paper-muted">
              Say it like you would to a helper: “Rahul, two atta, one salt”.
            </li>
          )}
        </ul>
      </div>

      {/* Slides down as lines are added, so the paper seems to feed out. */}
      <motion.div
        layout={still || lines.length === 0 ? false : "position"}
        transition={{ type: "spring", stiffness: 520, damping: 42 }}
        className="relative"
      >
        <div data-amount className="scroll-mt-1 bg-paper px-4 pb-3">
          <div className="border-t-2 border-dashed border-paper-ink pt-2 text-[15px]">
            {received ? "Paid" : "Total"}
          </div>
          <Amount value={billTotal(lines)} received={received} />
          {children}
        </div>
        <div className="torn-edge" aria-hidden />
      </motion.div>
    </motion.article>
  );
}

import { AnimatePresence, motion } from "framer-motion";
import type { ReactNode } from "react";
import type { TryBilling } from "@/components/landing/use-try-billing";
import { Ticker } from "@/components/kit/Ticker";
import { formatCurrency } from "@/lib/currency";
import { debtsOf, moneyOf } from "@/lib/sample-shop";
import { cn } from "@/lib/utils";

const SHELF = ["maggi", "atta", "milk", "tea"];

/** The same sample shop as the bill above, so whatever is billed there shows here. */
export function ShopAfter({ demo }: { demo: TryBilling }) {
  const money = moneyOf(demo.shop);
  return (
    <section aria-labelledby="after" className="border-y border-border bg-muted">
      <div className="mx-auto max-w-6xl px-4 py-14 md:px-6 md:py-20">
        <h2 id="after" className="max-w-xl text-2xl font-semibold leading-tight md:text-3xl">
          One bill keeps the whole shop up to date
        </h2>
        <p className="mt-2 max-w-xl text-muted-foreground">
          {demo.bills === 0
            ? "This is the same sample shop. Make a bill above and these change with it."
            : "These changed with the bill you just made. Make another and watch."}
        </p>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          <Panel title="Money">
            <dl>
              <Line name="Collected today">
                <span className="figure text-2xl">
                  <Ticker text={formatCurrency(money.collected)} settled />
                </span>
              </Line>
              <Line name="Still to collect">
                <span className="figure text-2xl">
                  <Ticker text={formatCurrency(money.owed)} settled />
                </span>
              </Line>
            </dl>
          </Panel>
          <Panel title="Stock">
            <dl>
              {SHELF.map((id) => {
                const product = demo.shop.products.find((item) => item.id === id)!;
                const low = product.stock <= (product.minStock ?? 10);
                return (
                  <Line key={id} name={product.name}>
                    <span
                      className={cn(
                        "flex items-baseline gap-1 whitespace-nowrap font-semibold transition-colors",
                        low && "text-tint-foreground",
                      )}
                    >
                      <Ticker text={String(product.stock)} settled /> left
                    </span>
                  </Line>
                );
              })}
            </dl>
          </Panel>
          <Panel title="Who owes you">
            <dl>
              <AnimatePresence initial={false} mode="popLayout">
                {debtsOf(demo.shop).map((debt) => (
                  <motion.div
                    key={debt.id}
                    layout="position"
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: 20 }}
                    transition={{ type: "spring", stiffness: 480, damping: 42 }}
                  >
                    <Line name={debt.name}>
                      <span className="font-semibold">
                        <Ticker text={formatCurrency(debt.amount)} settled />
                      </span>
                    </Line>
                  </motion.div>
                ))}
              </AnimatePresence>
            </dl>
          </Panel>
        </div>
      </div>
    </section>
  );
}

const Panel = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="rounded-xl border border-border bg-card px-4 pb-1 pt-3 md:px-5">
    <h3 className="text-[15px] font-semibold">{title}</h3>
    <div className="mt-1">{children}</div>
  </div>
);

const Line = ({ name, children }: { name: string; children: ReactNode }) => (
  <div className="flex min-h-12 items-center justify-between gap-4 border-t border-border text-[15px]">
    <dt className="min-w-0 truncate text-muted-foreground">{name}</dt>
    <dd className="shrink-0">{children}</dd>
  </div>
);

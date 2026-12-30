import { AnimatePresence, motion } from "framer-motion";
import type { TryBilling } from "@/components/landing/use-try-billing";
import { Ticker } from "@/components/kit/Ticker";
import { formatCurrency } from "@/lib/currency";
import { debtsOf, moneyOf } from "@/lib/sample-shop";
import { cn } from "@/lib/utils";

const SHELF = ["maggi", "atta", "milk", "tea"];
const FULL_SHELF = 16;

/** The same sample shop as the bill above, so whatever is billed there shows here. */
export function ShopAfter({ demo }: { demo: TryBilling }) {
  const money = moneyOf(demo.shop);
  return (
    <section aria-labelledby="after" className="bg-background">
      <div className="mx-auto max-w-6xl px-4 py-20 md:px-6 md:py-32">
        <h2
          id="after"
          className="max-w-3xl text-4xl font-semibold leading-[1.02] tracking-[-0.03em] md:text-6xl"
        >
          One bill keeps the whole shop up to date
        </h2>
        <p className="mt-4 max-w-xl text-muted-foreground md:text-lg">
          {demo.bills === 0
            ? "This is the same sample shop. Make a bill above and these change with it."
            : "These changed with the bill you just made. Make another and watch."}
        </p>

        <dl className="mt-12 grid gap-8 md:mt-16 md:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">Collected today</dt>
            <dd className="mt-2 text-[4.2rem] font-semibold leading-none tracking-[-0.04em] md:text-[5rem] lg:text-[7.5rem]">
              <Ticker text={formatCurrency(money.collected)} settled />
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Still to collect</dt>
            {/* An outline, like the total of a bill nobody has paid yet. */}
            <dd className="mt-2 text-[4.2rem] font-semibold leading-none tracking-[-0.04em] text-transparent [-webkit-text-stroke:2px_var(--key)] md:text-[5rem] lg:text-[7.5rem]">
              <Ticker text={formatCurrency(money.owed)} settled />
            </dd>
          </div>
        </dl>

        <div className="mt-14 grid gap-12 md:mt-20 md:grid-cols-2 md:gap-8">
          <div>
            <h3 className="font-semibold">On the shelf</h3>
            <ul className="mt-3">
              {SHELF.map((id) => {
                const product = demo.shop.products.find((item) => item.id === id)!;
                const low = product.stock <= (product.minStock ?? 10);
                return (
                  <li key={id} className="py-2.5">
                    <p className="flex justify-between gap-4 text-lg">
                      <span className="min-w-0 truncate">{product.name}</span>
                      <span
                        className={cn(
                          "flex shrink-0 items-baseline gap-1 whitespace-nowrap font-semibold transition-colors",
                          low && "text-tint-foreground",
                        )}
                      >
                        <Ticker text={String(product.stock)} settled /> left
                      </span>
                    </p>
                    <span aria-hidden className="mt-1.5 block h-2 bg-secondary">
                      <motion.span
                        className={cn("block h-full origin-left", low ? "bg-key" : "bg-foreground")}
                        initial={false}
                        animate={{ scaleX: Math.min(1, product.stock / FULL_SHELF) }}
                        transition={{ type: "spring", stiffness: 160, damping: 22 }}
                      />
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
          <div>
            <h3 className="font-semibold">Who owes you</h3>
            <ul className="mt-3">
              <AnimatePresence initial={false} mode="popLayout">
                {debtsOf(demo.shop).map((debt) => (
                  <motion.li
                    key={debt.id}
                    layout="position"
                    initial={{ opacity: 0, x: -30 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 60 }}
                    transition={{ type: "spring", stiffness: 420, damping: 36 }}
                    className="flex items-baseline justify-between gap-4 py-2.5 text-2xl font-semibold tracking-tight md:text-3xl"
                  >
                    {debt.name}
                    <Ticker text={formatCurrency(debt.amount)} settled />
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

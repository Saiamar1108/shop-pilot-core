import { Link } from "@tanstack/react-router";
import { motion, useReducedMotion } from "framer-motion";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Amount } from "@/components/printer/Amount";
import { RollingNumber } from "@/components/printer/RollingNumber";
import { sum, type Debt, type LowItem, type Payment } from "@/lib/day-book";
import { formatCurrency } from "@/lib/currency";
import type { ShopChanges } from "@/lib/shop-changes";
import { cn } from "@/lib/utils";

const PAYMENTS_SHOWN = 3;
const DEBTS_SHOWN = 3;
const STOCK_SHOWN = 4;

/**
 * Today, printed: money in, money still to come, and what is running out. If a bill
 * was made since this was last open, it first shows the shop as it was, then lets
 * the money cross the line and the stock count down.
 */
export function DayRoll({
  payments,
  debts,
  low,
  changes,
  onCaughtUp,
}: {
  payments: Payment[];
  debts: Debt[];
  low: LowItem[];
  changes: ShopChanges | null;
  onCaughtUp?: () => void;
}) {
  const still = useReducedMotion();
  const [caughtUp, setCaughtUp] = useState(!changes || Boolean(still));
  const [crossing, setCrossing] = useState<{ from: number; to: number } | null>(null);
  const paper = useRef<HTMLDivElement>(null);
  const collectedAt = useRef<HTMLDivElement>(null);
  const owedAt = useRef<HTMLDivElement>(null);

  // Short on purpose: 0.6 seconds from first movement to final figures.
  useLayoutEffect(() => {
    if (caughtUp || !changes) {
      onCaughtUp?.();
      return;
    }
    if (changes.paid > 0) {
      const middle = (element: HTMLElement | null) =>
        element ? element.offsetTop + element.offsetHeight / 2 - 18 : 0;
      setCrossing({ from: middle(owedAt.current), to: middle(collectedAt.current) });
    }
    const timer = setTimeout(
      () => {
        setCaughtUp(true);
        onCaughtUp?.();
      },
      changes.paid > 0 ? 460 : 240,
    );
    return () => clearTimeout(timer);
    // once, when the roll first appears
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const before = caughtUp ? null : changes;
  const collected = sum(payments) - (before?.paid ?? 0);
  // Bills made and paid since then were owed for a moment: that money crosses the
  // line. Bills left unpaid are new, so the amount owed rolls up to include them.
  const owedChange = before ? (before.paid > 0 ? before.paid : -before.billed) : 0;
  const owed = sum(debts) + owedChange;
  const shownPayments = payments
    .filter((payment) => !before?.paidIds.includes(payment.invoiceId))
    .slice(0, PAYMENTS_SHOWN);

  const justSold = changes?.stock ?? [];
  const stock = [
    ...justSold.map((item) => ({ ...item, stock: before ? item.before : item.after })),
    ...low.filter((item) => !justSold.some((sold) => sold.productId === item.productId)),
  ].slice(0, Math.max(STOCK_SHOWN, Math.min(justSold.length + 1, 6)));

  return (
    <motion.article
      ref={paper}
      aria-label="Today"
      className="relative mx-auto w-full max-w-[21.5rem] text-paper-ink drop-shadow-[0_10px_10px_rgb(0_0_0/0.22)] md:max-w-[24rem]"
      initial={{ y: "-30%" }}
      animate={{ y: 0 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
    >
      <div className="bg-paper px-4 pb-3 pt-3">
        <section id="tour-revenue-card" aria-label="Collected today">
          <Heading to="/invoices" link="All invoices">
            Collected today
          </Heading>
          <div ref={collectedAt}>
            <Amount value={Math.max(0, collected)} received settled />
          </div>
          {payments.length === 0 ? (
            <Note>Nothing yet. Payments print here as they come in.</Note>
          ) : (
            <ul className="mt-1 [@media(max-height:700px)]:[&>li:nth-child(n+2)]:hidden">
              {shownPayments.map((payment) => (
                <Row
                  key={`${payment.invoiceId}-${payment.at}`}
                  mark="received"
                  name={payment.customer}
                  value={formatCurrency(payment.amount)}
                  printing={
                    Boolean(caughtUp && changes?.paidIds.includes(payment.invoiceId)) && !still
                  }
                />
              ))}
            </ul>
          )}
        </section>

        <section
          aria-label="Still to come"
          className="-mx-4 mt-2 border-t-2 border-dashed border-paper-ink px-4 pt-2"
        >
          <Heading to="/customers" link="Everyone who owes">
            Still to come
          </Heading>
          <div ref={owedAt}>
            <Amount value={Math.max(0, owed)} received={false} settled />
          </div>
          {debts.length === 0 ? (
            <Note>Everyone has paid.</Note>
          ) : (
            <ul className="mt-1">
              {debts.slice(0, DEBTS_SHOWN).map((debt) => (
                <Row
                  key={debt.customerId}
                  mark="owed"
                  name={debt.customer}
                  detail={
                    debt.days === 0 ? "today" : debt.days === 1 ? "1 day" : `${debt.days} days`
                  }
                  value={formatCurrency(debt.amount)}
                />
              ))}
            </ul>
          )}
        </section>

        <section
          aria-label="Stock"
          className="-mx-4 mt-2 border-t-2 border-dashed border-paper-ink px-4 pt-2"
        >
          <Heading to="/inventory" link="All stock">
            {justSold.length > 0 ? "Stock after that sale" : "Running low"}
          </Heading>
          {stock.length === 0 ? (
            <Note>Every shelf has enough.</Note>
          ) : (
            <ul className="mt-1">
              {stock.map((item) => (
                <li
                  key={item.productId}
                  className="flex min-h-10 items-center justify-between gap-3 text-[17px] leading-tight"
                >
                  <span className="min-w-0 py-1">{item.name}</span>
                  <span className="flex shrink-0 items-baseline gap-1 font-semibold">
                    {item.stock > 0 ? (
                      <>
                        <RollingNumber text={String(item.stock)} settled /> left
                      </>
                    ) : (
                      "None left"
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <div className="torn-edge" aria-hidden />

      {crossing && changes && (
        <motion.span
          aria-hidden
          className="pointer-events-none absolute right-4 top-0 z-10 rounded bg-panel px-2.5 py-1 text-xl font-bold text-panel-foreground"
          initial={{ y: crossing.from, opacity: 0 }}
          animate={{ y: crossing.to, opacity: [0, 1, 1, 0] }}
          transition={{
            y: { type: "spring", stiffness: 420, damping: 38, delay: 0.14 },
            opacity: { duration: 0.5, times: [0, 0.15, 0.85, 1], delay: 0.06 },
          }}
          onAnimationComplete={() => setCrossing(null)}
        >
          {formatCurrency(changes.paid)}
        </motion.span>
      )}
      <p className="sr-only" role="status">
        {caughtUp &&
          changes &&
          changes.paid > 0 &&
          `${formatCurrency(changes.paid)} was just paid.`}
      </p>
    </motion.article>
  );
}

const Note = ({ children }: { children: ReactNode }) => (
  <p className="py-2 text-[15px] text-paper-muted">{children}</p>
);

function Heading({
  to,
  link,
  children,
}: {
  to: "/invoices" | "/customers" | "/inventory";
  link: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-xl font-bold leading-tight">{children}</h2>
      <Link
        to={to}
        className="-mr-1 inline-flex min-h-11 shrink-0 items-center px-1 text-[15px] font-semibold underline decoration-dashed underline-offset-4"
      >
        {link}
      </Link>
    </div>
  );
}

/** Solid dot: received. Hollow dot: still owed. The same rule as the big numbers. */
function Row({
  mark,
  name,
  detail,
  value,
  printing = false,
}: {
  mark: "received" | "owed";
  name: string;
  detail?: string;
  value: string;
  printing?: boolean;
}) {
  return (
    <li className="relative flex min-h-10 items-center gap-2.5 overflow-hidden text-[17px] leading-tight">
      <span
        aria-hidden
        className={cn(
          "h-3 w-3 shrink-0 rounded-full border-2 border-paper-ink",
          mark === "received" && "bg-paper-ink",
        )}
      />
      <span className="min-w-0 flex-1 truncate py-1">{name}</span>
      {detail && <span className="shrink-0 text-[15px] text-paper-muted">{detail}</span>}
      <span className="shrink-0 font-semibold">{value}</span>
      {printing && (
        <motion.span
          aria-hidden
          className="pointer-events-none absolute inset-0 border-l-4 border-paper-ink bg-paper"
          initial={{ x: "0%", opacity: 1 }}
          animate={{ x: "100%", opacity: [1, 1, 0] }}
          transition={{ duration: 0.2, ease: "linear", times: [0, 0.95, 1] }}
        />
      )}
    </li>
  );
}

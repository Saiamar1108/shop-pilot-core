import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Check } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { WeekBars } from "@/components/dashboard/WeekBars";
import { Ticker } from "@/components/kit/Ticker";
import { Wash } from "@/components/kit/Wash";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  getCustomers,
  getInvoices,
  getProducts,
  getSettings,
  type BusinessProfile,
  type Customer,
  type Invoice,
  type Product,
} from "@/lib/api";
import { subscribeToCache } from "@/lib/apiCache";
import { requireAuth } from "@/lib/auth-guard";
import { formatCurrency } from "@/lib/currency";
import {
  lastDays,
  nextSteps,
  paymentsOn,
  runningLow,
  sum,
  whoOwes,
  type NextStep,
} from "@/lib/day-book";
import { debtReminder, openWhatsApp } from "@/lib/invoice";
import { noteReminder, remindedToday } from "@/lib/reminders";
import { takeChanges } from "@/lib/shop-changes";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/dashboard")({
  ssr: false, // the session lives in the browser, so the server cannot check it
  beforeLoad: requireAuth,
  head: () => ({ meta: [{ title: "Overview — ShopPilot AI" }] }),
  component: OverviewPage,
});

type Shop = {
  invoices: Invoice[];
  products: Product[];
  customers: Customer[];
  business: BusinessProfile;
};

const WEEK = 7;
const ROWS = 5;
const spring = { type: "spring", stiffness: 480, damping: 42 } as const;

const firstName = (name: string) => name.split(" ")[0];
const dayCount = (days: number) => (days === 1 ? "1 day" : `${days} days`);
const timeOf = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });

/** What to do, why, and what the button says. */
function describe(step: NextStep) {
  if (step.kind === "remind") {
    return {
      why: `${step.name} has owed ${formatCurrency(step.amount)} for ${dayCount(step.days)}.`,
      button: `Remind ${firstName(step.name)}`,
    };
  }
  if (step.kind === "restock") {
    return {
      why:
        step.stock <= 0
          ? `${step.name} is sold out.`
          : `${step.name} runs out in about ${dayCount(step.daysLeft ?? 1)}.`,
      button: "Order more",
    };
  }
  return { why: "Nothing needs chasing. Ready for the next customer.", button: "Make a bill" };
}

function OverviewPage() {
  const navigate = useNavigate();
  const still = useReducedMotion();
  const [shop, setShop] = useState<Shop | null>(null);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [reminded, setReminded] = useState(remindedToday);
  const [chosenDay, setChosenDay] = useState(WEEK - 1);

  // After a sale this first shows the shop as it was, then lets the figures move.
  const [changes] = useState(takeChanges);
  const [caughtUp, setCaughtUp] = useState(!changes || Boolean(still));
  const ready = shop !== null;
  useEffect(() => {
    if (!ready || caughtUp) return;
    const timer = setTimeout(() => setCaughtUp(true), 380);
    return () => clearTimeout(timer);
  }, [ready, caughtUp]);

  const load = useCallback(async () => {
    try {
      const [invoices, products, customers, settings] = await Promise.all([
        getInvoices(),
        getProducts(),
        getCustomers(),
        getSettings(),
      ]);
      setShop({ invoices, products, customers, business: settings.business });
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void load();
    const stops = ["invoices", "products", "customers"].map((key) =>
      subscribeToCache(key, () => void load()),
    );
    return () => stops.forEach((stop) => stop());
  }, [load]);

  const day = useMemo(() => {
    if (!shop) return null;
    const now = new Date();
    return {
      week: lastDays(shop.invoices, now, WEEK),
      payments: paymentsOn(shop.invoices, now),
      debts: whoOwes(shop.invoices, now),
      low: runningLow(shop.products, shop.invoices, now),
      steps: nextSteps({ ...shop, now, remindedToday: reminded }),
    };
  }, [shop, reminded]);

  const remind = (customerId: string) => {
    const debt = day?.debts.find((item) => item.customerId === customerId);
    if (!debt || !shop) return;
    const phone = shop.customers.find((item) => item.id === customerId)?.phone ?? "";
    try {
      openWhatsApp(phone, debtReminder(debt, shop.business));
      noteReminder(customerId);
      setReminded(remindedToday());
      setNotice(
        `WhatsApp is open with a message for ${firstName(debt.customer)}. Press send there.`,
      );
    } catch {
      setNotice(`${debt.customer} has no mobile number saved. Add it on the Customers page.`);
    }
  };

  const run = (step: NextStep) => {
    setNotice(null);
    if (step.kind === "remind") remind(step.customerId);
    else void navigate({ to: step.kind === "bill" ? "/billing" : "/purchase-orders" });
  };

  if (!day) {
    return (
      <DashboardLayout title="Overview">
        {failed ? (
          <div role="alert" className="glass-card mx-auto mt-8 max-w-md rounded-xl p-6 text-center">
            <h2 className="text-lg font-semibold">Today’s figures did not load</h2>
            <p className="mt-1 text-muted-foreground">Check the connection, then try again.</p>
            <Button className="mt-4 h-11 px-6" onClick={() => void load()}>
              Try again
            </Button>
          </div>
        ) : (
          <div role="status" className="grid gap-4 lg:grid-cols-5">
            <span className="sr-only">Adding up today…</span>
            <Skeleton className="h-16 rounded-xl lg:col-span-5" />
            <Skeleton className="h-72 rounded-xl lg:col-span-3" />
            <Skeleton className="h-72 rounded-xl lg:col-span-2" />
          </div>
        )}
      </DashboardLayout>
    );
  }

  const before = caughtUp ? null : changes;
  const paidBefore = before?.paid ?? 0;
  const week = day.week.map((item, index) =>
    index === WEEK - 1 ? { ...item, amount: Math.max(0, item.amount - paidBefore) } : item,
  );
  // A bill made and paid since then was owed for a moment, so that money moves across.
  // A bill left unpaid is new, so the amount owed grows to include it.
  const owed = sum(day.debts) + (before ? (before.paid > 0 ? before.paid : -before.billed) : 0);
  const payments = day.payments.filter((item) => !before?.paidIds.includes(item.invoiceId));
  const sold = changes?.stock ?? [];
  const stock = [
    ...sold.map((item) => ({
      ...item,
      stock: before ? item.before : item.after,
      daysLeft: day.low.find((low) => low.productId === item.productId)?.daysLeft ?? null,
    })),
    ...day.low.filter((item) => !sold.some((other) => other.productId === item.productId)),
  ].slice(0, Math.max(ROWS, sold.length));
  const step = day.steps[0];
  const shownDay = week[chosenDay];

  return (
    <DashboardLayout title="Overview">
      <div className="grid gap-4 lg:grid-cols-5">
        <section
          aria-label="Do next"
          className="relative overflow-hidden rounded-xl bg-tint text-tint-foreground lg:col-span-5"
        >
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div
              key={step.kind + (step.name ?? "")}
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -18 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-4"
            >
              <p className="font-medium">{describe(step).why}</p>
              <Button variant="key" className="h-11 px-5 max-sm:w-full" onClick={() => run(step)}>
                {describe(step).button}
              </Button>
            </motion.div>
          </AnimatePresence>
          <p role="status" className={cn("text-sm", (notice || failed) && "px-4 pb-3")}>
            {notice ?? (failed ? "The connection is down. These are the last figures." : "")}
          </p>
        </section>

        <section
          id="tour-revenue-card"
          aria-label="Money"
          className="glass-card relative flex flex-col justify-between rounded-xl p-4 md:p-5 lg:col-span-3"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-normal text-muted-foreground">
                {chosenDay === WEEK - 1
                  ? "Collected today"
                  : `Collected on ${shownDay.date.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short" })}`}
              </h2>
              <p className="figure mt-1.5 text-3xl">
                <Ticker text={formatCurrency(shownDay.amount)} settled />
              </p>
            </div>
            <div className="text-right">
              <h2 className="text-sm font-normal text-muted-foreground">Still to collect</h2>
              <p className="figure mt-1.5 text-xl md:text-2xl">
                <Ticker text={formatCurrency(Math.max(0, owed))} settled />
              </p>
            </div>
          </div>
          {/* The money just received, moving from one figure to the other. */}
          {changes && changes.paid > 0 && !still && (
            <motion.span
              aria-hidden
              className="pointer-events-none absolute left-40 right-4 top-11 md:left-48"
              initial={{ x: "0%", opacity: 0 }}
              animate={{ x: "-62%", opacity: [0, 1, 1, 0] }}
              transition={{
                duration: 0.5,
                delay: 0.08,
                ease: "easeInOut",
                opacity: { duration: 0.5, delay: 0.08, times: [0, 0.15, 0.75, 1] },
              }}
            >
              <span className="float-right rounded-md bg-primary px-2 py-1 text-sm font-medium text-primary-foreground">
                {formatCurrency(changes.paid)}
              </span>
            </motion.span>
          )}
          <div className="mt-5">
            <WeekBars days={week} chosen={chosenDay} onChoose={setChosenDay} />
          </div>
          <p className="sr-only" role="status">
            {caughtUp &&
              changes &&
              changes.paid > 0 &&
              `${formatCurrency(changes.paid)} was just paid.`}
          </p>
        </section>

        <Panel title="Who owes you" to="/customers" link="Customers" className="lg:col-span-2">
          {day.debts.length === 0 ? (
            <Empty>Everyone has paid.</Empty>
          ) : (
            <ul>
              {day.debts.slice(0, ROWS - 1).map((debt) => {
                const done = reminded.has(debt.customerId);
                return (
                  <Row key={debt.customerId}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{debt.customer}</span>
                      <span className="text-sm text-muted-foreground">
                        {debt.days === 0 ? "Since today" : `For ${dayCount(debt.days)}`}
                      </span>
                    </span>
                    <span className="font-semibold">{formatCurrency(debt.amount)}</span>
                    <Button
                      variant="outline"
                      className="h-11 w-[6.5rem] pointer-fine:h-9"
                      aria-label={
                        done ? `Remind ${debt.customer} again` : `Remind ${debt.customer}`
                      }
                      onClick={() => remind(debt.customerId)}
                    >
                      {done ? (
                        <motion.span
                          initial={{ opacity: 0, scale: 0.7 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={spring}
                          className="flex items-center gap-1.5"
                        >
                          <Check aria-hidden /> Opened
                        </motion.span>
                      ) : (
                        "Remind"
                      )}
                    </Button>
                  </Row>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel title="Payments today" to="/invoices" link="Invoices" className="lg:col-span-3">
          {day.payments.length === 0 ? (
            <Empty>No payments yet today. They show up here as they come in.</Empty>
          ) : (
            <ul>
              <AnimatePresence initial={false}>
                {payments.slice(0, ROWS).map((payment) => (
                  <motion.li
                    key={`${payment.invoiceId}-${payment.at}`}
                    layout="position"
                    initial={{ opacity: 0, y: -14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={spring}
                    className="relative isolate -mx-4 flex min-h-14 items-center gap-3 border-t border-border px-4 md:-mx-5 md:px-5"
                  >
                    {changes?.paidIds.includes(payment.invoiceId) && <Wash />}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{payment.customer}</span>
                      <span className="text-sm text-muted-foreground">{payment.invoiceId}</span>
                    </span>
                    <span className="text-sm text-muted-foreground">{timeOf(payment.at)}</span>
                    <span className="min-w-16 text-right font-semibold">
                      {formatCurrency(payment.amount)}
                    </span>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          )}
        </Panel>

        <Panel
          title={sold.length > 0 ? "Stock after that sale" : "Running low"}
          to="/inventory"
          link="Inventory"
          className="lg:col-span-2"
        >
          {stock.length === 0 ? (
            <Empty>Every product has enough stock.</Empty>
          ) : (
            <ul>
              {stock.map((item) => (
                <Row key={item.productId}>
                  {caughtUp && sold.some((other) => other.productId === item.productId) && <Wash />}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{item.name}</span>
                    {item.stock > 0 && item.daysLeft !== null && (
                      <span className="text-sm text-muted-foreground">
                        About {dayCount(item.daysLeft)} of sales
                      </span>
                    )}
                  </span>
                  <span
                    className={cn(
                      "flex items-baseline gap-1 font-semibold",
                      item.stock <= 0 && "text-tint-foreground",
                    )}
                  >
                    {item.stock > 0 ? (
                      <>
                        <Ticker text={String(item.stock)} settled /> left
                      </>
                    ) : (
                      "Sold out"
                    )}
                  </span>
                </Row>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </DashboardLayout>
  );
}

const Empty = ({ children }: { children: ReactNode }) => (
  <p className="border-t border-border py-6 text-muted-foreground">{children}</p>
);

const Row = ({ children }: { children: ReactNode }) => (
  <li className="relative isolate -mx-4 flex min-h-14 items-center gap-3 border-t border-border px-4 md:-mx-5 md:px-5">
    {children}
  </li>
);

function Panel({
  title,
  to,
  link,
  className,
  children,
}: {
  title: string;
  to: "/customers" | "/invoices" | "/inventory";
  link: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className={cn(
        "glass-card overflow-hidden rounded-xl px-4 pb-1 text-[15px] md:px-5",
        className,
      )}
    >
      <div className="flex min-h-12 items-center justify-between gap-3">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        <Link
          to={to}
          className="group -mr-1 inline-flex min-h-11 items-center gap-1 px-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          {link}
          <ArrowRight
            className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
            aria-hidden
          />
        </Link>
      </div>
      {children}
    </section>
  );
}

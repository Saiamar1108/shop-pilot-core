import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { MotionConfig } from "framer-motion";
import { Receipt } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { DayRoll } from "@/components/dashboard/DayRoll";
import { Machine } from "@/components/printer/Machine";
import { MachineKey } from "@/components/printer/MachineKey";
import { RollingNumber } from "@/components/printer/RollingNumber";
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
import { nextSteps, paymentsOn, runningLow, whoOwes, type NextStep } from "@/lib/day-book";
import { debtReminder, openWhatsApp } from "@/lib/invoice";
import { noteReminder, remindedToday } from "@/lib/reminders";
import { takeChanges } from "@/lib/shop-changes";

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

const firstName = (name: string) => name.split(" ")[0];
const dayCount = (days: number) => (days === 1 ? "1 day" : `${days} days`);

/** What to do, why, and what the key says. */
function describe(step: NextStep) {
  if (step.kind === "remind") {
    return {
      why: `${step.name} has owed ${formatCurrency(step.amount)} for ${dayCount(step.days)}.`,
      key: `Remind ${firstName(step.name)}`,
    };
  }
  if (step.kind === "restock") {
    return {
      why:
        step.stock <= 0
          ? `${step.name} is sold out.`
          : `${step.name} runs out in about ${dayCount(step.daysLeft ?? 1)}.`,
      key: "Order more",
    };
  }
  return { why: "Nothing needs chasing. Ready for the next customer.", key: "Make a bill" };
}

function OverviewPage() {
  const navigate = useNavigate();
  const [shop, setShop] = useState<Shop | null>(null);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [reminded, setReminded] = useState(remindedToday);
  const [changes] = useState(takeChanges);
  const [caughtUp, setCaughtUp] = useState(false);
  // Of what was just sold, the shelf worth knowing about is the emptiest one.
  const emptiest = changes?.stock.reduce((a, b) => (b.after < a.after ? b : a), changes.stock[0]);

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
      payments: paymentsOn(shop.invoices, now),
      debts: whoOwes(shop.invoices, now),
      low: runningLow(shop.products, shop.invoices, now),
      steps: nextSteps({ ...shop, now, remindedToday: reminded }),
    };
  }, [shop, reminded]);

  const run = (step: NextStep) => {
    setNotice(null);
    if (step.kind === "bill") {
      void navigate({ to: "/billing" });
      return;
    }
    if (step.kind === "restock") {
      void navigate({ to: "/purchase-orders" });
      return;
    }
    const debt = day?.debts.find((item) => item.customerId === step.customerId);
    const phone = shop?.customers.find((item) => item.id === step.customerId)?.phone ?? "";
    if (!debt || !shop) return;
    try {
      openWhatsApp(phone, debtReminder(debt, shop.business));
      noteReminder(step.customerId);
      setReminded(remindedToday());
      setNotice(`WhatsApp is open with a message for ${firstName(step.name)}. Press send there.`);
    } catch {
      setNotice(`${step.name} has no mobile number saved. Add it on the Customers page.`);
    }
  };

  const [first, ...others] = day?.steps ?? [];

  return (
    <DashboardLayout title="Overview" fill>
      <MotionConfig reducedMotion="user">
        <Machine
          paper={
            day ? (
              <DayRoll
                payments={day.payments}
                debts={day.debts}
                low={day.low}
                changes={changes}
                onCaughtUp={() => setCaughtUp(true)}
              />
            ) : (
              <div className="mx-auto max-w-[21.5rem] md:max-w-[24rem]">
                <p
                  role="status"
                  className="bg-paper px-4 pb-6 pt-7 text-xl font-bold text-paper-ink"
                >
                  {failed ? "Today’s figures did not load." : "Adding up today…"}
                </p>
                <div aria-hidden className="torn-edge" />
              </div>
            )
          }
          panel={
            <>
              {emptiest && !notice && (
                <p className="mb-1 text-[17px] leading-snug md:mb-3 md:text-xl">
                  <RollingNumber
                    text={String(caughtUp ? emptiest.after : emptiest.before)}
                    settled
                    className="font-bold"
                  />{" "}
                  left of {emptiest.name}
                </p>
              )}
              {failed && !day ? (
                <p role="alert" className="text-[17px] font-medium md:text-2xl">
                  Check the connection, then try again.
                </p>
              ) : (
                <p className="text-[17px] font-medium leading-snug md:text-3xl">
                  {first ? describe(first).why : "Looking at your shop…"}
                </p>
              )}
              <p role="status" className="text-[15px] md:mt-2 md:text-lg">
                {notice ??
                  (failed && day ? "Showing the last figures. The connection is down." : "")}
              </p>

              <div className="mt-3.5 grid grid-cols-[5.5rem_minmax(0,1fr)] gap-3 md:mt-6 md:grid-cols-[8rem_minmax(0,1fr)]">
                <MachineKey
                  tone="panel"
                  id="tour-new-invoice"
                  className="h-[4.75rem] text-base md:h-28 md:text-lg"
                  aria-label="New bill"
                  onClick={() => void navigate({ to: "/billing" })}
                >
                  <span className="flex flex-col items-center gap-0.5">
                    <Receipt className="h-7 w-7" aria-hidden />
                    New bill
                  </span>
                </MachineKey>
                <MachineKey
                  tone="go"
                  className="h-[4.75rem] md:h-28 lg:text-3xl"
                  disabled={!first && !failed}
                  onClick={() => (first ? run(first) : void load())}
                >
                  {first ? describe(first).key : failed ? "Try again" : "One moment"}
                </MachineKey>
              </div>

              {others.length > 0 && (
                <section className="mt-10 hidden md:block" aria-label="After that">
                  <h2 className="text-lg font-bold">After that</h2>
                  <ul className="mt-1">
                    {others.slice(0, 3).map((step) => (
                      <li
                        key={step.kind + step.name}
                        className="flex min-h-12 items-center justify-between gap-4 border-t border-border text-[17px]"
                      >
                        <span>{describe(step).why}</span>
                        <button
                          type="button"
                          onClick={() => run(step)}
                          className="min-h-11 shrink-0 px-1 font-semibold underline underline-offset-4"
                        >
                          {describe(step).key}
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          }
        />
      </MotionConfig>
    </DashboardLayout>
  );
}

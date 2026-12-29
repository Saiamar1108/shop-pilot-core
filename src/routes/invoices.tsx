import { createFileRoute, Link } from "@tanstack/react-router";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronRight, Download, Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { InvoiceDetail } from "@/components/invoices/InvoiceDetail";
import { OpenRow } from "@/components/kit/OpenRow";
import { Segmented } from "@/components/kit/Segmented";
import { SidePanel } from "@/components/kit/SidePanel";
import { Ticker } from "@/components/kit/Ticker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useIsMobile } from "@/hooks/use-mobile";
import { useReminder } from "@/hooks/use-reminder";
import {
  getCustomers,
  getInvoices,
  getSettings,
  type BusinessProfile,
  type Customer,
  type Invoice,
} from "@/lib/api";
import { subscribeToCache } from "@/lib/apiCache";
import { requireAuth } from "@/lib/auth-guard";
import { byDay, findBills, rangeOf, type Period } from "@/lib/bill-book";
import { formatCurrency } from "@/lib/currency";
import { whoOwes } from "@/lib/day-book";
import { formatTime } from "@/lib/format-date";
import { detectDuplicateInvoices, exportInvoicesCsv, getInvoiceOutstanding } from "@/lib/invoice";

export const Route = createFileRoute("/invoices")({
  ssr: false, // the session lives in the browser, so the server cannot check it
  beforeLoad: requireAuth,
  // ?open=FM-2026-0001 opens that bill
  validateSearch: (search: Record<string, unknown>): { open?: string } =>
    typeof search.open === "string" ? { open: search.open } : {},
  head: () => ({ meta: [{ title: "Invoices — ShopPilot AI" }] }),
  component: InvoicesPage,
});

type Shop = { invoices: Invoice[]; customers: Customer[]; business: BusinessProfile };

const PAGE_SIZE = 40;
const PERIODS: Array<{ value: Period; label: string }> = [
  { value: "any", label: "Any time" },
  { value: "today", label: "Today" },
  { value: "week", label: "Last 7 days" },
  { value: "month", label: "This month" },
  { value: "custom", label: "Pick dates" },
];

function InvoicesPage() {
  const isPhone = useIsMobile();
  const { open } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { reminded, notice, setNotice, remind } = useReminder();
  const [shop, setShop] = useState<Shop | null>(null);
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<"all" | "unpaid">("all");
  const [period, setPeriod] = useState<Period>("any");
  const [custom, setCustom] = useState({ from: "", to: "" });
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [chosenId, setChosenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [invoices, customers, settings] = await Promise.all([
        getInvoices(),
        getCustomers(),
        getSettings(),
      ]);
      setShop({ invoices, customers, business: settings.business });
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void load();
    const stops = ["invoices", "customers", "settings"].map((key) =>
      subscribeToCache(key, () => void load()),
    );
    return () => stops.forEach((stop) => stop());
  }, [load]);

  useEffect(() => {
    if (!open || !shop) return;
    setChosenId(open);
    void navigate({ search: {}, replace: true });
  }, [open, shop, navigate]);

  const repeats = useMemo(() => detectDuplicateInvoices(shop?.invoices ?? []), [shop]);
  const found = useMemo(() => {
    const now = new Date();
    const bills = findBills(shop?.invoices ?? [], {
      query,
      range: rangeOf(period, now, custom),
    });
    const amountOf =
      view === "unpaid" ? getInvoiceOutstanding : (invoice: Invoice) => invoice.amount;
    const unpaid = bills.filter((invoice) => getInvoiceOutstanding(invoice) > 0);
    const shown = view === "unpaid" ? unpaid : bills;
    const newest = [...shown].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return {
      count: bills.length,
      unpaidCount: unpaid.length,
      shown: newest,
      total: shown.reduce((sum, item) => sum + amountOf(item), 0),
      // Days are cut whole before paging, so a day's total is always the full day.
      days: byDay(newest, now, amountOf),
    };
  }, [shop, query, period, custom, view]);

  if (!shop) {
    return (
      <DashboardLayout title="Invoices">
        {failed ? (
          <div role="alert" className="glass-card mx-auto mt-8 max-w-md rounded-xl p-6 text-center">
            <h2 className="text-lg font-semibold">Your bills did not load</h2>
            <p className="mt-1 text-muted-foreground">Check the connection, then try again.</p>
            <Button className="mt-4 h-11 px-6" onClick={() => void load()}>
              Try again
            </Button>
          </div>
        ) : (
          <div role="status" className="space-y-3">
            <span className="sr-only">Loading your bills…</span>
            <Skeleton className="h-14 w-56" />
            <Skeleton className="h-12" />
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="h-16" />
            ))}
          </div>
        )}
      </DashboardLayout>
    );
  }

  if (shop.invoices.length === 0) {
    return (
      <DashboardLayout title="Invoices">
        <div className="glass-card mx-auto mt-8 max-w-md rounded-xl p-6 text-center">
          <h2 className="text-lg font-semibold">No bills yet</h2>
          <p className="mt-1 text-muted-foreground">
            Every bill you make is kept here, day by day.
          </p>
          <Button variant="key" className="mt-4 h-11 px-6" asChild>
            <Link to="/billing">Make a bill</Link>
          </Button>
        </div>
      </DashboardLayout>
    );
  }

  // Wider screens always show a bill. Phones open one when tapped.
  const chosen =
    shop.invoices.find((invoice) => invoice.id === chosenId) ??
    (isPhone ? undefined : found.shown[0]);
  const filtered = Boolean(query.trim()) || period !== "any" || view !== "all";

  const narrow = (change: () => void) => {
    change();
    setLimit(PAGE_SIZE);
  };

  let room = limit;
  const pages = found.days.flatMap((day) => {
    if (room <= 0) return [];
    const bills = day.bills.slice(0, room);
    room -= bills.length;
    return [{ ...day, shown: bills }];
  });

  return (
    <DashboardLayout title="Invoices">
      <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_21rem] xl:grid-cols-[minmax(0,1fr)_25rem]">
        <div className="min-w-0">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 className="text-sm font-normal text-muted-foreground">
                {view === "unpaid" ? "Still to collect" : "Billed"}
              </h2>
              <p className="figure mt-1.5 text-3xl">
                <Ticker text={formatCurrency(found.total)} settled />
              </p>
            </div>
            <Button
              variant="outline"
              className="h-11"
              disabled={found.shown.length === 0}
              onClick={() => exportInvoicesCsv(found.shown)}
            >
              <Download aria-hidden /> Export {found.shown.length}
            </Button>
          </div>

          <div className="mt-4 flex flex-col gap-2 xl:flex-row">
            <Segmented
              label="Which bills"
              options={[
                { value: "all", label: `All (${found.count})` },
                { value: "unpaid", label: `Not paid (${found.unpaidCount})` },
              ]}
              value={view}
              onChange={(next) => narrow(() => setView(next))}
              className="xl:w-72"
            />
            <div className="relative flex-1">
              <Search
                aria-hidden
                className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                type="search"
                aria-label="Find a bill"
                placeholder="Customer, number or product"
                value={query}
                onChange={(event) => narrow(() => setQuery(event.target.value))}
                className="h-12 pl-10 text-base md:text-base"
              />
            </div>
          </div>

          <div
            role="group"
            aria-label="When"
            className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0"
          >
            {PERIODS.map((item) => (
              <Button
                key={item.value}
                variant={period === item.value ? "default" : "outline"}
                aria-pressed={period === item.value}
                className="h-11 shrink-0 pointer-fine:h-9"
                onClick={() => narrow(() => setPeriod(item.value))}
              >
                {item.label}
              </Button>
            ))}
          </div>
          {period === "custom" && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, ease: "easeOut" }}
              className="mt-3 grid grid-cols-2 gap-3"
            >
              {(["from", "to"] as const).map((edge) => (
                <label key={edge} className="text-sm font-medium">
                  {edge === "from" ? "From" : "To"}
                  <Input
                    type="date"
                    value={custom[edge]}
                    min={edge === "to" ? custom.from : undefined}
                    max={edge === "from" ? custom.to : undefined}
                    onChange={(event) =>
                      narrow(() =>
                        setCustom((current) => ({ ...current, [edge]: event.target.value })),
                      )
                    }
                    className="mt-1.5 h-11 px-2 text-base md:text-sm"
                  />
                </label>
              ))}
            </motion.div>
          )}

          {failed && (
            <p role="status" className="mt-3 text-sm text-muted-foreground">
              The connection is down. These are the last figures.
            </p>
          )}

          {pages.map((day) => (
            <section key={day.key} aria-label={day.label} className="mt-5">
              <h3 className="flex items-baseline justify-between gap-3 border-b border-foreground px-3 pb-2 text-sm font-semibold max-md:-mx-4 max-md:px-4">
                {day.label}
                <span className="font-normal text-muted-foreground">
                  {day.bills.length === 1 ? "1 bill" : `${day.bills.length} bills`},{" "}
                  {formatCurrency(day.total)}
                </span>
              </h3>
              <ul>
                <AnimatePresence initial={false} mode="popLayout">
                  {day.shown.map((invoice) => {
                    const due = getInvoiceOutstanding(invoice);
                    return (
                      <OpenRow
                        key={invoice.id}
                        label={`Open ${invoice.id}, ${invoice.customer}`}
                        group="invoice-here"
                        current={!isPhone && chosen?.id === invoice.id}
                        onOpen={() => {
                          setNotice(null);
                          setChosenId(invoice.id);
                        }}
                      >
                        <span className="pointer-events-none min-w-0 flex-1">
                          <span className="block truncate font-medium">{invoice.customer}</span>
                          <span className="block truncate text-sm text-muted-foreground">
                            {formatTime(invoice.createdAt)}, {invoice.id}
                          </span>
                        </span>
                        <span className="pointer-events-none text-right">
                          <span className="block font-semibold">
                            {formatCurrency(invoice.amount)}
                          </span>
                          {(due > 0 || repeats.has(invoice.id)) && (
                            <span className="block text-sm text-tint-foreground">
                              {repeats.has(invoice.id)
                                ? "Made twice?"
                                : due < invoice.amount
                                  ? `${formatCurrency(due)} left`
                                  : "Not paid"}
                            </span>
                          )}
                        </span>
                        <ChevronRight
                          aria-hidden
                          className="pointer-events-none h-4 w-4 shrink-0 text-muted-foreground"
                        />
                      </OpenRow>
                    );
                  })}
                </AnimatePresence>
              </ul>
            </section>
          ))}

          {found.shown.length === 0 && (
            <div className="py-10 text-center">
              <p className="text-muted-foreground">
                {view === "unpaid" && !query.trim()
                  ? "Everything here is paid."
                  : "No bill matches."}
              </p>
              {filtered && (
                <Button
                  variant="outline"
                  className="mt-3 h-11"
                  onClick={() =>
                    narrow(() => {
                      setQuery("");
                      setPeriod("any");
                      setView("all");
                    })
                  }
                >
                  Show every bill
                </Button>
              )}
            </div>
          )}
          {found.shown.length > limit && (
            <Button
              variant="outline"
              className="mt-4 h-11 w-full"
              onClick={() => setLimit((current) => current + PAGE_SIZE)}
            >
              Show {Math.min(PAGE_SIZE, found.shown.length - limit)} more
            </Button>
          )}
        </div>

        <SidePanel
          isPhone={isPhone}
          label={chosen ? `Bill ${chosen.id}` : "Bill"}
          id={chosen?.id}
          onClose={() => setChosenId(null)}
        >
          {chosen && (
            <InvoiceDetail
              key={chosen.id}
              invoice={chosen}
              business={shop.business}
              customer={shop.customers.find((item) => item.id === chosen.customerId)}
              repeats={repeats.get(chosen.id)}
              reminded={reminded.has(chosen.customerId)}
              notice={notice}
              // One message for everything they owe, not one for each bill.
              onRemind={() => {
                setChosenId(chosen.id);
                const debt = whoOwes(shop.invoices, new Date()).find(
                  (item) => item.customerId === chosen.customerId,
                );
                const customer = shop.customers.find((item) => item.id === chosen.customerId);
                if (debt) remind(debt, customer?.phone ?? "", shop.business);
              }}
              onPaid={() => {
                setChosenId(chosen.id);
                void load();
              }}
            />
          )}
        </SidePanel>
      </div>
    </DashboardLayout>
  );
}

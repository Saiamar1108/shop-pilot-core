import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { ArrowRight, Download, FileText } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { RankList } from "@/components/kit/RankList";
import { ScrubBars } from "@/components/kit/ScrubBars";
import { Segmented } from "@/components/kit/Segmented";
import { Ticker } from "@/components/kit/Ticker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  getInvoices,
  getProducts,
  getSettings,
  type BusinessProfile,
  type Invoice,
  type Product,
} from "@/lib/api";
import { exportReportCsv, exportReportPdf } from "@/lib/analytics-export";
import { subscribeToCache } from "@/lib/apiCache";
import { requireAuth } from "@/lib/auth-guard";
import { findBills, rangeOf, type Period } from "@/lib/bill-book";
import { formatCurrency } from "@/lib/currency";
import { buildReport, busiestHour, changeText, notSelling } from "@/lib/report";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/analytics")({
  ssr: false, // the session lives in the browser, so the server cannot check it
  beforeLoad: requireAuth,
  head: () => ({ meta: [{ title: "Analytics — ShopPilot AI" }] }),
  component: AnalyticsPage,
});

type Shop = { invoices: Invoice[]; products: Product[]; business: BusinessProfile };

const PERIODS: Array<{ value: Period; label: string }> = [
  { value: "today", label: "Today" },
  { value: "week", label: "Last 7 days" },
  { value: "month", label: "This month" },
  { value: "any", label: "All time" },
  { value: "custom", label: "Pick dates" },
];
const hourName = (hour: number) =>
  new Intl.DateTimeFormat("en-IN", { hour: "numeric" }).format(new Date(2000, 0, 1, hour));

function AnalyticsPage() {
  const [shop, setShop] = useState<Shop | null>(null);
  const [failed, setFailed] = useState(false);
  const [period, setPeriod] = useState<Period>("month");
  const [custom, setCustom] = useState({ from: "", to: "" });
  const [measure, setMeasure] = useState<"billed" | "profit">("billed");
  const [group, setGroup] = useState<"products" | "categories">("products");
  const [chosen, setChosen] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [invoices, products, settings] = await Promise.all([
        getInvoices(),
        getProducts(),
        getSettings(),
      ]);
      setShop({ invoices, products, business: settings.business });
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void load();
    const stops = ["invoices", "products"].map((key) => subscribeToCache(key, () => void load()));
    return () => stops.forEach((stop) => stop());
  }, [load]);

  const book = useMemo(() => {
    if (!shop) return null;
    const now = new Date();
    return {
      report: buildReport({ ...shop, period, now, custom }),
      stuck: notSelling(shop.products, shop.invoices, now),
      busiest: busiestHour(findBills(shop.invoices, { range: rangeOf(period, now, custom) })),
    };
  }, [shop, period, custom]);

  if (!shop || !book) {
    return (
      <DashboardLayout title="Analytics">
        {failed ? (
          <div role="alert" className="glass-card mx-auto mt-8 max-w-md rounded-xl p-6 text-center">
            <h2 className="text-lg font-semibold">Your figures did not load</h2>
            <p className="mt-1 text-muted-foreground">Check the connection, then try again.</p>
            <Button className="mt-4 h-11 px-6" onClick={() => void load()}>
              Try again
            </Button>
          </div>
        ) : (
          <div role="status" className="grid gap-4 lg:grid-cols-5">
            <span className="sr-only">Adding up your sales…</span>
            <Skeleton className="h-11 lg:col-span-5" />
            <Skeleton className="h-96 rounded-xl lg:col-span-3" />
            <Skeleton className="h-96 rounded-xl lg:col-span-2" />
          </div>
        )}
      </DashboardLayout>
    );
  }

  if (shop.invoices.length === 0) {
    return (
      <DashboardLayout title="Analytics">
        <div className="glass-card mx-auto mt-8 max-w-md rounded-xl p-6 text-center">
          <h2 className="text-lg font-semibold">Nothing to add up yet</h2>
          <p className="mt-1 text-muted-foreground">
            After your first bill you will see what sells, what earns and when you are busy.
          </p>
          <Button variant="key" className="mt-4 h-11 px-6" asChild>
            <Link to="/billing">Make a bill</Link>
          </Button>
        </div>
      </DashboardLayout>
    );
  }

  const { report, stuck, busiest } = book;
  const picked = chosen === null ? null : report.bars[chosen];
  const when =
    period === "custom"
      ? [custom.from && `from ${custom.from}`, custom.to && `to ${custom.to}`]
          .filter(Boolean)
          .join(" ") || "All time"
      : (PERIODS.find((item) => item.value === period)?.label ?? "");
  const name = measure === "billed" ? "Billed" : "Profit";
  const stuckValue = stuck.reduce((sum, item) => sum + item.value, 0);
  const pick = (change: () => void) => {
    change();
    setChosen(null);
  };

  const makePdf = async () => {
    setProblem(null);
    try {
      await exportReportPdf(report, when, shop.business.storeName || "Your shop");
    } catch {
      setProblem("The PDF could not be made. Try again.");
    }
  };

  return (
    <DashboardLayout title="Analytics">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="When"
          className="-mx-4 flex min-w-0 gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0"
        >
          {PERIODS.map((item) => (
            <Button
              key={item.value}
              variant={period === item.value ? "default" : "outline"}
              aria-pressed={period === item.value}
              className="h-11 shrink-0 pointer-fine:h-9"
              onClick={() => pick(() => setPeriod(item.value))}
            >
              {item.label}
            </Button>
          ))}
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            className="h-11 pointer-fine:h-9"
            onClick={() => exportReportCsv(report, when)}
          >
            <Download aria-hidden /> Export
          </Button>
          <Button
            variant="outline"
            className="h-11 pointer-fine:h-9"
            onClick={() => void makePdf()}
          >
            <FileText aria-hidden /> PDF
          </Button>
        </div>
      </div>
      {problem && (
        <p role="alert" className="mt-2 text-sm font-medium text-destructive">
          {problem}
        </p>
      )}
      {failed && (
        <p role="status" className="mt-2 text-sm text-muted-foreground">
          The connection is down. These are the last figures.
        </p>
      )}
      {period === "custom" && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16, ease: "easeOut" }}
          className="mt-3 grid max-w-md grid-cols-2 gap-3"
        >
          {(["from", "to"] as const).map((edge) => (
            <label key={edge} className="text-sm font-medium">
              {edge === "from" ? "From" : "To"}
              <Input
                type="date"
                value={custom[edge]}
                onChange={(event) =>
                  pick(() => setCustom((current) => ({ ...current, [edge]: event.target.value })))
                }
                className="mt-1.5 h-11 px-2 text-base md:text-sm"
              />
            </label>
          ))}
        </motion.div>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <section
          aria-label={name}
          className="glass-card min-w-0 rounded-xl p-4 md:p-5 lg:col-span-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-normal text-muted-foreground">
                {picked ? picked.name : name}
              </h2>
              <p className="figure mt-1.5 text-3xl">
                <Ticker text={formatCurrency((picked ?? report)[measure])} settled />
              </p>
              <p className="mt-1.5 text-sm text-muted-foreground">
                {picked
                  ? name
                  : report.before
                    ? changeText(report[measure], report.before[measure], report.before.label)
                    : `From ${report.bills === 1 ? "1 bill" : `${report.bills} bills`}`}
              </p>
            </div>
            <Segmented
              label="What to show"
              options={[
                { value: "billed", label: "Sales" },
                { value: "profit", label: "Profit" },
              ]}
              value={measure}
              onChange={(next) => pick(() => setMeasure(next))}
              className="w-44"
            />
          </div>
          <div className="mt-4">
            <ScrubBars
              label={`${name}, ${when}`}
              bars={report.bars.map((bar) => ({ ...bar, value: bar[measure] }))}
              chosen={chosen}
              onChoose={setChosen}
              format={formatCurrency}
            />
          </div>
          {measure === "profit" && report.noCost > 0 && (
            <p className="mt-3 text-sm text-muted-foreground">
              Leaves out {formatCurrency(report.noCost)} of sales that had no cost price.
            </p>
          )}
          <details className="group mt-2">
            <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center text-sm text-muted-foreground underline underline-offset-4 [&::-webkit-details-marker]:hidden">
              Show as a table
            </summary>
            <div className="max-h-64 overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-muted-foreground">
                  <tr>
                    <th className="py-1.5 font-normal">When</th>
                    <th className="py-1.5 text-right font-normal">Billed</th>
                    <th className="py-1.5 text-right font-normal">Profit</th>
                  </tr>
                </thead>
                <tbody>
                  {report.bars.map((bar) => (
                    <tr key={bar.key} className="border-t border-border">
                      <td className="py-1.5">{bar.name}</td>
                      <td className="py-1.5 text-right">{formatCurrency(bar.billed)}</td>
                      <td className="py-1.5 text-right">{formatCurrency(bar.profit)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </section>

        <Card title="In this time" className="lg:col-span-2">
          <dl className="text-[15px]">
            {[
              ["Money collected", formatCurrency(report.collected)],
              [
                measure === "billed" ? "Profit" : "Billed",
                formatCurrency(measure === "billed" ? report.profit : report.billed),
              ],
              ["Bills", report.bills.toLocaleString("en-IN")],
              [
                "Average bill",
                report.bills > 0 ? formatCurrency(report.billed / report.bills) : "None yet",
              ],
              ["Customers", report.customers.length.toLocaleString("en-IN")],
              [
                "Busiest hour",
                busiest === null
                  ? "Too few bills to say"
                  : `${hourName(busiest)} to ${hourName((busiest + 1) % 24)}`,
              ],
            ].map(([term, value]) => (
              <div
                key={term}
                className="flex min-h-12 items-center justify-between gap-4 border-t border-border first:border-t-0"
              >
                <dt className="text-muted-foreground">{term}</dt>
                <dd className="text-right font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
        </Card>

        <Card
          title={group === "products" ? "What earns the most" : "What sells the most"}
          className="lg:col-span-3"
          side={
            <Segmented
              label="Grouped by"
              options={[
                { value: "products", label: "Products" },
                { value: "categories", label: "Categories" },
              ]}
              value={group}
              onChange={setGroup}
              className="w-52"
            />
          }
        >
          <RankList
            key={group}
            empty="Nothing sold in this time."
            rows={report[group].map((item) => ({
              id: item.id,
              name: item.name,
              detail:
                group === "products" ? `${item.qty} sold` : `${formatCurrency(item.profit)} profit`,
              value: formatCurrency(group === "products" ? item.profit : item.billed),
              size: group === "products" ? item.profit : item.billed,
            }))}
          />
        </Card>

        <Card title="Best customers" className="lg:col-span-2">
          <RankList
            empty="Nobody bought in this time."
            rows={report.customers.map((item) => ({
              id: item.id,
              name: item.name,
              detail: item.qty === 1 ? "1 bill" : `${item.qty} bills`,
              value: formatCurrency(item.billed),
              size: item.billed,
            }))}
          />
        </Card>

        <Card
          title="Not sold for a month"
          className="lg:col-span-5"
          side={
            stuckValue > 0 && (
              <span className="text-sm text-muted-foreground">
                {formatCurrency(stuckValue)} on the shelf
              </span>
            )
          }
        >
          {stuck.length === 0 ? (
            <p className="py-6 text-muted-foreground">Everything in stock is selling.</p>
          ) : (
            <ul className="grid gap-x-8 md:grid-cols-2">
              {stuck.slice(0, 8).map((item) => (
                <li key={item.id} className="border-t border-border">
                  <Link
                    to="/inventory"
                    search={{ open: item.id }}
                    className="group -mx-2 flex min-h-12 items-center gap-3 rounded-md px-2 text-[15px] transition-colors hover:bg-accent"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{item.name}</span>
                      <span className="text-sm text-muted-foreground">{item.stock} in stock</span>
                    </span>
                    <span className="font-semibold">{formatCurrency(item.value)}</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                      aria-hidden
                    />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </DashboardLayout>
  );
}

const Card = ({
  title,
  side,
  className,
  children,
}: {
  title: string;
  side?: ReactNode;
  className?: string;
  children: ReactNode;
}) => (
  <section
    aria-label={title}
    className={cn("glass-card min-w-0 rounded-xl px-4 pb-3 pt-3 md:px-5", className)}
  >
    <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <h2 className="text-[15px] font-semibold">{title}</h2>
      {side}
    </div>
    {children}
  </section>
);

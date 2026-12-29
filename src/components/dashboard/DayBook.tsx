import { Link } from "@tanstack/react-router";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { AnalyticsSummary, Invoice } from "@/lib/api";
import {
  chartAxis,
  chartBar,
  chartColor,
  chartGrid,
  chartLegend,
  chartMoneyAxis,
  chartTooltip,
} from "@/lib/chart-theme";
import { formatCurrency } from "@/lib/currency";
import { getTopUnpaidCustomers } from "@/lib/invoice";
import { buildLast7DaysRevenue } from "@/lib/sales-chart";

// The day's page of the shop ledger: money in on the left, money owed on the
// right, with the ledger's red margin rule between them.
export function DayBook({
  invoices,
  analytics,
  loading,
}: {
  invoices: Invoice[];
  analytics: AnalyticsSummary | null;
  loading: boolean;
}) {
  const today = new Date();
  const todaysInvoices = invoices.filter(
    (invoice) => new Date(invoice.createdAt).toDateString() === today.toDateString(),
  );
  const collected = todaysInvoices.reduce((sum, invoice) => sum + invoice.paidAmount, 0);
  const billed = todaysInvoices.reduce((sum, invoice) => sum + invoice.total, 0);
  const owing = getTopUnpaidCustomers(invoices, [], 4);
  const unpaidCount = invoices.filter((invoice) => invoice.status !== "paid").length;
  const count = todaysInvoices.length;

  return (
    <section
      aria-label="Day book"
      className="glass-card grid rounded-xl lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]"
    >
      <div id="tour-revenue-card" className="min-w-0 p-4 md:p-6">
        <h2 className="text-base font-medium">
          Collected today
          <span className="ml-2 font-normal text-muted-foreground">
            {today.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}
          </span>
        </h2>
        <div className="figure mt-1 text-4xl text-accent-brand md:text-5xl">
          {loading ? "…" : formatCurrency(collected)}
        </div>
        <p className="mt-2 text-[15px] text-muted-foreground">
          {loading
            ? "Adding up today's invoices"
            : count === 0
              ? "No invoices yet today."
              : `${count} ${count === 1 ? "invoice" : "invoices"} worth ${formatCurrency(billed)}, ${formatCurrency(analytics?.todayProfit ?? 0)} profit.`}
        </p>
        <h3 className="mt-6 text-sm font-medium">Last 7 days</h3>
        <div className="-ml-2 mt-2 h-48">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={buildLast7DaysRevenue(invoices)}>
              <CartesianGrid {...chartGrid} />
              <XAxis
                dataKey="m"
                {...chartAxis}
                interval={0}
                tickFormatter={(label: string) => label.split(" ")[0]}
              />
              <YAxis {...chartMoneyAxis} />
              <Tooltip {...chartTooltip} />
              <Legend {...chartLegend} />
              <Bar
                dataKey="collected"
                name="Collected"
                stackId="day"
                fill={chartColor.collected}
                stroke="var(--color-card)"
                maxBarSize={chartBar.maxBarSize}
              />
              <Bar
                dataKey="pending"
                name="Still owed"
                stackId="day"
                fill={chartColor.pending}
                stroke="var(--color-card)"
                {...chartBar}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="ledger-rule flex min-w-0 flex-col p-4 md:p-6">
        <h2 className="text-base font-medium">Still to collect</h2>
        <div className="figure mt-1 text-4xl text-destructive">
          {loading ? "…" : formatCurrency(analytics?.pendingRevenue ?? 0)}
        </div>
        <p className="mt-2 text-[15px] text-muted-foreground">
          {loading
            ? "Checking unpaid invoices"
            : unpaidCount === 0
              ? "Everyone has paid."
              : `${unpaidCount} unpaid ${unpaidCount === 1 ? "invoice" : "invoices"}. Largest balances:`}
        </p>
        {owing.length > 0 && (
          <ul className="mt-4 divide-y divide-border border-y border-border">
            {owing.map((row) => (
              <li key={row.id} className="flex items-baseline justify-between gap-3 py-2.5">
                <span className="truncate">{row.name}</span>
                <span className="font-medium">{formatCurrency(row.pendingAmount)}</span>
              </li>
            ))}
          </ul>
        )}
        {unpaidCount > 0 && (
          <Link
            to="/customers"
            hash="pending-payments"
            className="mt-auto pt-4 font-medium text-primary underline-offset-4 hover:underline"
          >
            Send payment reminders
          </Link>
        )}
      </div>
    </section>
  );
}

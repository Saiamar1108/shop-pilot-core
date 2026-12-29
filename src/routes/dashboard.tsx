import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { FileText } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { DashboardLayout } from "@/components/DashboardLayout";
import { AIInsightsWidget } from "@/components/dashboard/AIInsightsWidget";
import { DayBook } from "@/components/dashboard/DayBook";
import { LowStockAlerts } from "@/components/dashboard/LowStockAlerts";
import { PageSection } from "@/components/dashboard/PageSection";
import { RecentInvoices } from "@/components/dashboard/RecentInvoices";
import { EmptyState } from "@/components/ui/empty-state";
import { getAnalytics, getInvoices, getProducts, type AnalyticsSummary, type Invoice, type Product } from "@/lib/api";
import { formatGrowthRate } from "@/lib/analytics";
import { formatCurrency } from "@/lib/currency";
import { chartAxis, chartBar, chartColor, chartGrid, chartMoneyAxis, chartTooltip } from "@/lib/chart-theme";
import { subscribeToCache } from "@/lib/apiCache";
import { requireAuth } from "@/lib/auth-guard";

export const Route = createFileRoute("/dashboard")({
  ssr: false, // the session lives in the browser, so the server cannot check it
  beforeLoad: requireAuth,
  head: () => ({ meta: [{ title: "Dashboard — ShopPilot AI" }] }),
  component: DashboardPage,
});

function DashboardPage() {
  const navigate = useNavigate();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const load = async (showLoading = true) => {
      try {
        if (showLoading) setLoading(true);
        setError(null);
        const [invoiceData, productData, analyticsData] = await Promise.all([
          getInvoices(),
          getProducts(),
          getAnalytics(),
        ]);
        if (!active) return;
        setInvoices(invoiceData);
        setProducts(productData);
        setAnalytics(analyticsData);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Unable to load dashboard data");
      } finally {
        if (active && showLoading) setLoading(false);
      }
    };

    void load(true);

    const unsubInvoices = subscribeToCache("invoices", () => void load(false));
    const unsubProducts = subscribeToCache("products", () => void load(false));
    const unsubAnalytics = subscribeToCache("analytics", () => void load(false));

    return () => {
      active = false;
      unsubInvoices();
      unsubProducts();
      unsubAnalytics();
    };
  }, []);

  const threshold = analytics?.lowStockThreshold ?? 10;
  const lowStock = useMemo(
    () => products.filter((product) => product.stock <= threshold),
    [products, threshold],
  );
  const recentInvoices = useMemo(
    () =>
      [...invoices]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 6),
    [invoices],
  );

  const allTime: Array<[label: string, value: string]> = analytics
    ? [
        ["Billed", formatCurrency(analytics.totalBilled)],
        ["Collected", formatCurrency(analytics.revenueReceived)],
        ["Profit", formatCurrency(analytics.profit)],
        ["Profit this month", formatCurrency(analytics.monthlyProfit ?? 0)],
        ["Growth this month", formatGrowthRate(analytics.growthRate)],
        ["Invoices", analytics.totalOrders.toLocaleString("en-IN")],
        ["Average invoice", formatCurrency(analytics.avgOrderValue)],
        ["Active customers", analytics.activeCustomers.toLocaleString("en-IN")],
        ["Customers who return", `${analytics.repeatCustomerRate}%`],
      ]
    : [];

  return (
    <DashboardLayout title="Overview">
      <div className="space-y-4 md:space-y-5">
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-destructive bg-card p-4 text-destructive"
          >
            {error}
          </div>
        )}

        <DayBook invoices={invoices} analytics={analytics} loading={loading} />

        <div className="grid gap-4 md:gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <PageSection title="Recent invoices">
            {loading ? (
              <p className="py-6 text-muted-foreground">Loading invoices…</p>
            ) : recentInvoices.length === 0 ? (
              <EmptyState
                icon={FileText}
                title="No invoices yet"
                description="Your latest invoices will be listed here."
                actionLabel="Create an invoice"
                onAction={() => navigate({ to: "/billing" })}
              />
            ) : (
              <RecentInvoices invoices={recentInvoices} />
            )}
          </PageSection>

          <PageSection
            title="Running low"
            description={
              loading || lowStock.length === 0
                ? undefined
                : `${lowStock.length} ${lowStock.length === 1 ? "product has" : "products have"} ${threshold} or fewer left`
            }
          >
            {loading ? (
              <p className="py-6 text-muted-foreground">Checking stock…</p>
            ) : lowStock.length === 0 ? (
              <p className="text-muted-foreground">
                Nothing is running low. Products with {threshold} or fewer left will show here.
              </p>
            ) : (
              <LowStockAlerts products={lowStock.slice(0, 6)} />
            )}
          </PageSection>
        </div>

        <div className="grid gap-4 md:gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <PageSection title="Profit by month">
            {!analytics?.monthlyProfitTrends?.length ? (
              <p className="py-6 text-muted-foreground">
                {loading
                  ? "Loading profit…"
                  : "Profit shows here once you sell products that have a cost price."}
              </p>
            ) : (
              <div className="-ml-2 h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.monthlyProfitTrends}>
                    <CartesianGrid {...chartGrid} />
                    <XAxis
                      dataKey="month"
                      {...chartAxis}
                      tickFormatter={(month: string) =>
                        new Date(`${month}-01T00:00`).toLocaleDateString("en-IN", {
                          month: "short",
                          year: "2-digit",
                        })
                      }
                    />
                    <YAxis {...chartMoneyAxis} />
                    <Tooltip {...chartTooltip} />
                    <Bar dataKey="profit" name="Profit" fill={chartColor.profit} {...chartBar} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </PageSection>

          <div id="tour-ai-insights">
            <AIInsightsWidget insights={analytics?.recommendations.slice(0, 4)} loading={loading} />
          </div>
        </div>

        {allTime.length > 0 && (
          <PageSection title="Business so far">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-5">
              {allTime.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-sm text-muted-foreground">{label}</dt>
                  <dd className="figure mt-1 text-xl">{value}</dd>
                </div>
              ))}
            </dl>
          </PageSection>
        )}
      </div>
    </DashboardLayout>
  );
}

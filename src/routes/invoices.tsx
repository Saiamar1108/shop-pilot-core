import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { PageSection } from "@/components/dashboard/PageSection";
import { PaymentStatusBadge } from "@/components/billing/PaymentStatusBadge";
import { InvoiceActions } from "@/components/billing/InvoiceActions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { StatCard } from "@/components/StatCard";
import {
  Receipt,
  CircleCheckBig,
  Clock3,
  Wallet,
  Download,
  Copy,
  Star,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Plus,
} from "lucide-react";
import {
  getCustomers,
  getInvoices,
  getInvoiceSummary,
  getSettings,
  updateInvoicePayment,
  addInvoicePayment,
  type BusinessProfile,
  type Customer,
  type FinancialSummary,
  type Invoice,
} from "@/lib/api";
import { formatCurrency } from "@/lib/currency";
import { paymentsFor } from "@/lib/day-book";
import { subscribeToCache } from "@/lib/apiCache";
import { emitDataRefresh } from "@/lib/live-refresh";
import {
  calculateInvoiceProfit,
  detectDuplicateInvoices,
  exportInvoicesCsv,
  getInvoiceOutstanding,
  getMostPurchasedProducts,
  getTopUnpaidCustomers,
  isBestCustomer,
} from "@/lib/invoice";
import { toast } from "sonner";
import { formatDate } from "@/lib/format-date";
import { requireAuth } from "@/lib/auth-guard";

export const Route = createFileRoute("/invoices")({
  ssr: false, // the session lives in the browser, so the server cannot check it
  beforeLoad: requireAuth,
  head: () => ({ meta: [{ title: "Invoices — ShopPilot AI" }] }),
  component: InvoicesPage,
});

const PAGE_SIZE = 25;

function InvoicesPage() {
  const navigate = useNavigate();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [business, setBusiness] = useState<BusinessProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [status, setStatus] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [updatingInvoiceId, setUpdatingInvoiceId] = useState<string | null>(null);
  const [summary, setSummary] = useState<FinancialSummary | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [newPayment, setNewPayment] = useState<{ amount: string; method: string; note: string }>({
    amount: "",
    method: "Cash",
    note: "",
  });

  useEffect(() => {
    let active = true;

    const load = async (showLoading = true) => {
      try {
        if (showLoading) setLoading(true);
        setError(null);
        const [data, summaryData, customerData, settings] = await Promise.all([
          getInvoices(status === "all" ? undefined : { status }),
          getInvoiceSummary(status === "all" ? undefined : { status }),
          getCustomers(),
          getSettings(),
        ]);
        if (!active) return;
        setInvoices(data);
        setSummary(summaryData);
        setCustomers(customerData);
        setBusiness(settings.business);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Unable to load invoices");
      } finally {
        if (active && showLoading) setLoading(false);
      }
    };

    void load(true);

    const unsubInvoices = subscribeToCache("invoices", () => void load(false));
    const unsubCustomers = subscribeToCache("customers", () => void load(false));
    const unsubSettings = subscribeToCache("settings", () => void load(false));

    return () => {
      active = false;
      unsubInvoices();
      unsubCustomers();
      unsubSettings();
    };
  }, [status]);

  const customerMap = useMemo(
    () => new Map(customers.map((customer) => [customer.id, customer])),
    [customers],
  );

  const duplicateIds = useMemo(() => detectDuplicateInvoices(invoices), [invoices]);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return invoices.filter((invoice) => {
      const matchesQuery =
        !normalized ||
        invoice.id.toLowerCase().includes(normalized) ||
        invoice.customer.toLowerCase().includes(normalized) ||
        invoice.lineItems.some((item) => item.productName.toLowerCase().includes(normalized));

      if (!matchesQuery) return false;

      if (dateFrom) {
        const from = new Date(dateFrom);
        if (new Date(invoice.createdAt) < from) return false;
      }
      if (dateTo) {
        const to = new Date(dateTo);
        to.setHours(23, 59, 59, 999);
        if (new Date(invoice.createdAt) > to) return false;
      }

      return true;
    });
  }, [invoices, query, dateFrom, dateTo]);

  const topUnpaid = useMemo(
    () => getTopUnpaidCustomers(invoices, customers, 5),
    [invoices, customers],
  );

  const topProducts = useMemo(() => getMostPurchasedProducts(filtered, 5), [filtered]);

  const totals = useMemo(
    () => ({
      totalBilled: summary?.totalBilled ?? 0,
      totalCollected: summary?.collectedRevenue ?? 0,
      totalPending: summary?.pendingRevenue ?? 0,
    }),
    [summary],
  );

  const handleMarkPaid = async (invoiceId: string) => {
    try {
      setError(null);
      setUpdatingInvoiceId(invoiceId);
      const updated = await updateInvoicePayment(invoiceId, { status: "paid" });
      setInvoices((current) =>
        current.map((invoice) => (invoice.id === invoiceId ? updated : invoice)),
      );
      const latestSummary = await getInvoiceSummary(status === "all" ? undefined : { status });
      setSummary(latestSummary);
      emitDataRefresh();
      toast.success("Invoice marked as paid");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to mark invoice as paid");
    } finally {
      setUpdatingInvoiceId(null);
    }
  };

  const handleAddPayment = async (invoiceId: string) => {
    try {
      setError(null);
      setUpdatingInvoiceId(invoiceId);
      const amount = Number(newPayment.amount);
      const updated = await addInvoicePayment(invoiceId, {
        amount,
        paymentMethod: newPayment.method,
        note: newPayment.note,
      });
      setInvoices((current) =>
        current.map((invoice) => (invoice.id === invoiceId ? updated : invoice)),
      );
      const latestSummary = await getInvoiceSummary(status === "all" ? undefined : { status });
      setSummary(latestSummary);
      emitDataRefresh();
      setNewPayment({ amount: "", method: "Cash", note: "" });
      toast.success("Payment added successfully");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to add payment");
    } finally {
      setUpdatingInvoiceId(null);
    }
  };

  const handleRepeatInvoice = (invoice: Invoice) => {
    navigate({
      to: "/billing",
      search: { repeatInvoice: invoice.id },
    });
  };

  const handleExportCsv = () => {
    exportInvoicesCsv(filtered);
    toast.success("Invoice report exported as CSV");
  };

  return (
    <DashboardLayout title="Invoices">
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
          <StatCard
            label="Invoices"
            value={loading ? "…" : filtered.length.toLocaleString("en-IN")}
            icon={Receipt}
            accent="primary"
          />
          <StatCard
            label="Total billed"
            value={loading ? "…" : formatCurrency(totals.totalBilled)}
            icon={Wallet}
            accent="emerald"
          />
          <StatCard
            label="Collected"
            value={loading ? "…" : formatCurrency(totals.totalCollected)}
            icon={CircleCheckBig}
            accent="primary"
          />
          <StatCard
            label="Pending"
            value={loading ? "…" : formatCurrency(totals.totalPending)}
            icon={Clock3}
            accent="warning"
          />
        </div>

        {error && (
          <div className="rounded-2xl border border-destructive/20 bg-destructive/5 p-4 text-sm text-destructive">
            {error}
          </div>
        )}

        <PageSection title="All invoices" description={`${filtered.length} ${filtered.length === 1 ? "invoice" : "invoices"}`}>
          <div className="mb-5 grid grid-cols-2 items-end gap-3 lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))_auto]">
            <div className="col-span-2 lg:col-span-1">
              <Label htmlFor="invoice-search" className="mb-2 block">
                Search
              </Label>
              <Input
                id="invoice-search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Invoice, customer, or product"
              />
            </div>
            <div>
              <Label className="mb-2 block">Status</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger>
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="paid">Paid</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="partial">Partial</SelectItem>
                  <SelectItem value="sent">Sent</SelectItem>
                  <SelectItem value="overdue">Overdue</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="invoice-from" className="mb-2 block">From</Label>
              <Input id="invoice-from" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="invoice-to" className="mb-2 block">To</Label>
              <Input id="invoice-to" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
            </div>
            <Button variant="outline" onClick={handleExportCsv}>
              <Download /> Export CSV
            </Button>
          </div>

          {loading ? (
            <div className="py-8 text-sm text-muted-foreground">Loading invoices…</div>
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={Receipt}
              title={invoices.length === 0 ? "No invoices yet" : "No invoice matches"}
              description={
                invoices.length === 0
                  ? "Every invoice you create is kept here."
                  : "Try a different name, status or date."
              }
              actionLabel="Create an invoice"
              onAction={() => navigate({ to: "/billing" })}
            />
          ) : (
            <div className="-mx-4 divide-y divide-border border-t border-border md:-mx-5">
              {filtered.slice(0, visibleCount).map((invoice) => {
                const customer = customerMap.get(invoice.customerId);
                const outstanding = getInvoiceOutstanding(invoice);
                const profit = calculateInvoiceProfit(invoice);
                const isExpanded = expandedId === invoice.id;
                const isUnpaid = invoice.status !== "paid";

                return (
                  <div
                    key={invoice.id}
                    className={isExpanded ? "bg-muted" : undefined}
                  >
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 md:px-5">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{invoice.customer}</span>
                          <PaymentStatusBadge status={invoice.status} />
                          {duplicateIds.has(invoice.id) && (
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-warning/20 text-warning inline-flex items-center gap-1">
                              <AlertTriangle className="h-3 w-3" /> Possible duplicate
                            </span>
                          )}
                          {customer && isBestCustomer(customer) && (
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-accent-brand/15 text-accent-brand inline-flex items-center gap-1">
                              <Star className="h-3 w-3" /> VIP
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-sm text-muted-foreground">
                          {invoice.id}, {formatDate(invoice.createdAt)}
                          {isUnpaid && `, due ${formatDate(invoice.dueDate)}`}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="font-medium">{formatCurrency(invoice.amount)}</div>
                        {isUnpaid && outstanding < invoice.amount && (
                          <div className="text-sm text-destructive">
                            {formatCurrency(outstanding)} left
                          </div>
                        )}
                      </div>

                      <div className="flex w-full shrink-0 gap-1 sm:w-auto sm:min-w-60 sm:justify-end">
                        {isUnpaid && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={updatingInvoiceId === invoice.id}
                            onClick={() => void handleMarkPaid(invoice.id)}
                          >
                            Mark paid
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => handleRepeatInvoice(invoice)}
                        >
                          <Copy /> Repeat
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          aria-expanded={isExpanded}
                          aria-label={`Details of ${invoice.id}`}
                          onClick={() => setExpandedId(isExpanded ? null : invoice.id)}
                        >
                          Details {isExpanded ? <ChevronUp /> : <ChevronDown />}
                        </Button>
                      </div>
                    </div>

                    {isExpanded && business && (
                      <div className="space-y-4 px-4 pb-5 md:px-5">
                        <InvoiceActions
                          invoice={invoice}
                          business={business}
                          customer={customer}
                          compact
                        />

                        {invoice.paymentHistory.length > 0 && (
                          <div>
                            <h4 className="text-sm font-semibold mb-2">Payment History</h4>
                            <div className="space-y-2">
                              {invoice.paymentHistory.map((entry, index) => (
                                <div
                                  key={`${entry.date}-${index}`}
                                  className="flex justify-between text-sm rounded-lg border p-2 bg-background"
                                >
                                  <div>
                                    <span>
                                      {formatDate(entry.paidAt ?? entry.date)}, {entry.method}
                                    </span>
                                    {entry.note && (
                                      <p className="text-xs text-muted-foreground mt-0.5">
                                        {entry.note}
                                      </p>
                                    )}
                                  </div>
                                  <span className="font-medium">
                                    {formatCurrency(paymentsFor(invoice)[index].amount)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {invoice.status !== "paid" && (
                          <div className="rounded-lg border p-3 bg-background space-y-3">
                            <h4 className="text-sm font-semibold">Add Payment</h4>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                              <div>
                                <Label
                                  htmlFor={`payment-amount-${invoice.id}`}
                                  className="mb-1 block text-xs"
                                >
                                  Amount
                                </Label>
                                <Input
                                  id={`payment-amount-${invoice.id}`}
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  value={newPayment.amount}
                                  onChange={(e) =>
                                    setNewPayment({ ...newPayment, amount: e.target.value })
                                  }
                                  placeholder="Amount"
                                />
                              </div>
                              <div>
                                <Label
                                  htmlFor={`payment-method-${invoice.id}`}
                                  className="mb-1 block text-xs"
                                >
                                  Method
                                </Label>
                                <Select
                                  value={newPayment.method}
                                  onValueChange={(v) => setNewPayment({ ...newPayment, method: v })}
                                >
                                  <SelectTrigger id={`payment-method-${invoice.id}`}>
                                    <SelectValue placeholder="Payment Method" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="Cash">Cash</SelectItem>
                                    <SelectItem value="UPI">UPI</SelectItem>
                                    
                                  </SelectContent>
                                </Select>
                              </div>
                              <div>
                                <Label
                                  htmlFor={`payment-note-${invoice.id}`}
                                  className="mb-1 block text-xs"
                                >
                                  Note
                                </Label>
                                <Input
                                  id={`payment-note-${invoice.id}`}
                                  value={newPayment.note}
                                  onChange={(e) =>
                                    setNewPayment({ ...newPayment, note: e.target.value })
                                  }
                                  placeholder="Note (optional)"
                                />
                              </div>
                            </div>
                            <Button
                              size="sm"
                              onClick={() => handleAddPayment(invoice.id)}
                              disabled={
                                !newPayment.amount ||
                                Number(newPayment.amount) <= 0 ||
                                updatingInvoiceId === invoice.id
                              }
                            >
                              <Plus className="h-3.5 w-3.5 mr-1" />
                              {updatingInvoiceId === invoice.id ? "Adding..." : "Add Payment"}
                            </Button>
                          </div>
                        )}

                        <p className="text-sm text-muted-foreground">
                          {profit === null
                            ? "Profit is not known, because a product had no cost price."
                            : `Profit ${formatCurrency(profit)}.`}
                          {invoice.paidAt && ` Last paid ${formatDate(invoice.paidAt)}.`}
                        </p>

                        <div>
                          <h4 className="text-sm font-semibold mb-2">Products</h4>
                          <div className="space-y-1 text-sm">
                            {invoice.lineItems.map((item, index) => (
                              <div
                                key={`${item.productId}-${index}`}
                                className="flex justify-between"
                              >
                                <span>
                                  {item.productName} × {item.quantity}
                                </span>
                                <span>{formatCurrency(item.lineTotal)}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
              {filtered.length > visibleCount && (
                <div className="px-5 pt-4 text-center">
                  <Button variant="outline" onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}>
                    Show {Math.min(PAGE_SIZE, filtered.length - visibleCount)} more of{" "}
                    {filtered.length - visibleCount}
                  </Button>
                </div>
              )}
            </div>
          )}
        </PageSection>

        <div className="grid lg:grid-cols-2 gap-6">
          <PageSection title="Top unpaid customers">
            {topUnpaid.length === 0 ? (
              <EmptyState
                icon={AlertTriangle}
                title={loading ? "Loading invoices..." : "No payments yet."}
                description={loading ? "" : "Outstanding balances will appear here once invoices start to be paid."}
              />
            ) : (
              <div className="-my-1 divide-y divide-border">
                {topUnpaid.map((row) => (
                  <div key={row.id} className="flex justify-between gap-3 py-2.5">
                    <span className="font-medium">{row.name}</span>
                    <span className="text-destructive font-semibold">
                      {formatCurrency(row.pendingAmount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </PageSection>

          <PageSection title="Most purchased products" description="In the invoices shown above">
            {topProducts.length === 0 ? (
              <EmptyState
                icon={Receipt}
                title={loading ? "Loading invoices..." : "Generate your first invoice."}
                description={loading ? "" : "Once invoices are created, your most purchased products will appear here."}
              />
            ) : (
              <div className="-my-1 divide-y divide-border">
                {topProducts.map((product) => (
                  <div
                    key={product.name}
                    className="flex justify-between gap-3 py-2.5"
                  >
                    <span>{product.name}</span>
                    <span className="font-medium">
                      {product.units} sold, {formatCurrency(product.revenue)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </PageSection>
        </div>
      </div>
    </DashboardLayout>
  );
}

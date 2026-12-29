import { createFileRoute } from "@tanstack/react-router";
import { DashboardLayout } from "@/components/DashboardLayout";
import { StatCard } from "@/components/StatCard";
import { PageSection } from "@/components/dashboard/PageSection";
import { StatusBadge } from "@/components/dashboard/StatusBadge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Users,
  TrendingUp,
  AlertCircle,
  Star,
  Search,
  Mail,
  Phone,
  Plus,
  Pencil,
} from "lucide-react";
import { type FormEvent, useEffect, useMemo, useState } from "react";
import SendSmsModal from "@/components/ui/send-sms-modal";
import {
  createCustomer,
  getCustomers,
  getInvoices,
  getSettings,
  updateInvoicePayment,
  updateCustomer,
  type BusinessProfile,
  type Customer,
  type CustomerPayload,
  type Invoice,
} from "@/lib/api";
import { formatCurrency } from "@/lib/currency";
import { subscribeToCache } from "@/lib/apiCache";
import { PaymentStatusBadge } from "@/components/billing/PaymentStatusBadge";
import { DATA_REFRESH_EVENT, emitDataRefresh } from "@/lib/live-refresh";
import { generateReminderMessage, getInvoiceOutstanding, openWhatsApp } from "@/lib/invoice";
import { toast } from "sonner";
import { formatDate } from "@/lib/format-date";
import { cn } from "@/lib/utils";
import { requireAuth } from "@/lib/auth-guard";

export const Route = createFileRoute("/customers")({
  ssr: false, // the session lives in the browser, so the server cannot check it
  beforeLoad: requireAuth,
  head: () => ({ meta: [{ title: "Customers — ShopPilot AI" }] }),
  component: CustomersPage,
});

const PAGE_SIZE = 25;

function CustomersPage() {
  const [q, setQ] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [updatingInvoiceId, setUpdatingInvoiceId] = useState<string | null>(null);
  const [reminderCustomerId, setReminderCustomerId] = useState<string | null>(null);
  const [business, setBusiness] = useState<BusinessProfile | null>(null);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [isCustomerDialogOpen, setIsCustomerDialogOpen] = useState(false);
  const [smsOpen, setSmsOpen] = useState(false);
  const [smsTarget, setSmsTarget] = useState<{ name?: string; phone?: string } | null>(null);
  const [form, setForm] = useState<CustomerPayload>({
    name: "",
    phone: "",
    email: "",
    address: "",
    gstNumber: "",
    notes: "",
  });

  useEffect(() => {
    let active = true;

    const load = async (showLoading = true) => {
      try {
        if (showLoading) setLoading(true);
        setError(null);
        const [customerData, invoiceData, settings] = await Promise.all([
          getCustomers(),
          getInvoices(),
          getSettings(),
        ]);
        if (!active) return;
        setCustomers(customerData);
        setInvoices(invoiceData);
        setBusiness(settings.business);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Unable to load customers");
      } finally {
        if (active && showLoading) setLoading(false);
      }
    };

    void load(true);

    const unsubCustomers = subscribeToCache("customers", () => void load(false));
    const unsubInvoices = subscribeToCache("invoices", () => void load(false));
    const unsubSettings = subscribeToCache("settings", () => void load(false));

    return () => {
      active = false;
      unsubCustomers();
      unsubInvoices();
      unsubSettings();
    };
  }, []);

  const pending = useMemo(() => {
    const grouped = new Map<string, { customer: Customer; pendingAmount: number }>();
    for (const invoice of invoices) {
      const outstanding = getInvoiceOutstanding(invoice);
      if (outstanding <= 0) continue;
      const customerRef = customers.find((item) => item.id === invoice.customerId);
      if (!customerRef) continue;
      const current = grouped.get(customerRef.id);
      if (current) current.pendingAmount += outstanding;
      else grouped.set(customerRef.id, { customer: customerRef, pendingAmount: outstanding });
    }
    return [...grouped.values()]
      .sort((a, b) => b.pendingAmount - a.pendingAmount)
      .map((entry) => ({ ...entry.customer, pendingAmount: entry.pendingAmount }));
  }, [customers, invoices]);

  const handleSendReminder = async (customer: Customer) => {
    if (!business) {
      toast.error("Business settings not loaded yet.");
      return;
    }
    if (!customer.phone) {
      toast.error("Customer phone number is missing.");
      return;
    }

    const customerInvoices = invoices
      .filter((invoice) => invoice.customerId === customer.id)
      .filter((invoice) => getInvoiceOutstanding(invoice) > 0)
      .sort(
        (a, b) =>
          getInvoiceOutstanding(b) - getInvoiceOutstanding(a) ||
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );

    const targetInvoice = customerInvoices[0];
    if (!targetInvoice) {
      toast.error("No pending invoice found for this customer.");
      return;
    }

    try {
      setReminderCustomerId(customer.id);
      const message = generateReminderMessage({
        invoice: targetInvoice,
        business,
        customer,
      });
      openWhatsApp(customer.phone, message);
      toast.success(`Payment reminder opened for ${customer.name}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to send reminder");
    } finally {
      setReminderCustomerId(null);
    }
  };
  const vipCustomers = useMemo(
    () => customers.filter((customer) => customer.customerType === "VIP"),
    [customers],
  );
  const totalOutstanding = useMemo(
    () => customers.reduce((sum, customer) => sum + customer.pendingAmount, 0),
    [customers],
  );
  const avgOrderValue = useMemo(() => {
    const purchases = customers.reduce((sum, customer) => sum + customer.totalPurchases, 0);
    const spent = customers.reduce((sum, customer) => sum + customer.totalSpent, 0);
    return purchases ? spent / purchases : 0;
  }, [customers]);
  const recentOrders = useMemo(
    () =>
      [...invoices]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 10),
    [invoices],
  );

  const filtered = useMemo(
    () =>
      customers.filter(
        (c) =>
          c.name.toLowerCase().includes(q.toLowerCase()) ||
          c.email.toLowerCase().includes(q.toLowerCase()),
      ),
    [customers, q],
  );

  const currency = formatCurrency;

  const openAddCustomer = () => {
    setEditingCustomer(null);
    setForm({ name: "", phone: "", email: "", address: "", gstNumber: "", notes: "" });
    setFormError(null);
    setIsCustomerDialogOpen(true);
  };

  const openEditCustomer = (customer: Customer) => {
    setEditingCustomer(customer);
    setForm({
      name: customer.name,
      phone: customer.phone,
      email: customer.email,
      address: customer.address,
      gstNumber: customer.gstNumber,
      notes: customer.notes,
    });
    setFormError(null);
    setIsCustomerDialogOpen(true);
  };

  const updateForm = (field: keyof CustomerPayload, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const saveCustomer = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const phone = form.phone.trim();

    if (!/^[6-9]\d{9}$/.test(phone)) {
      setFormError("Enter a valid 10-digit Indian mobile number.");
      return;
    }

    try {
      setIsSaving(true);
      setFormError(null);
      const payload = {
        name: form.name.trim(),
        phone,
        email: form.email.trim(),
        address: (form.address ?? "").trim(),
        gstNumber: form.gstNumber?.trim() ?? "",
        notes: form.notes?.trim() ?? "",
      };
      const saved = editingCustomer
        ? await updateCustomer(editingCustomer.id, payload)
        : await createCustomer(payload);

      setCustomers((current) =>
        editingCustomer
          ? current.map((customer) => (customer.id === saved.id ? saved : customer))
          : [saved, ...current],
      );
      setIsCustomerDialogOpen(false);
    } catch (err) {
      const apiMessage =
        err && typeof err === "object" && "response" in err
          ? (err as { response?: { data?: { message?: string } } }).response?.data?.message
          : null;
      setFormError(apiMessage || (err instanceof Error ? err.message : "Unable to save customer"));
    } finally {
      setIsSaving(false);
    }
  };

  const handleMarkInvoicePaid = async (invoiceId: string) => {
    try {
      setUpdatingInvoiceId(invoiceId);
      await updateInvoicePayment(invoiceId, { status: "paid" });
      const [customerData, invoiceData] = await Promise.all([getCustomers(), getInvoices()]);
      setCustomers(customerData);
      setInvoices(invoiceData);
      emitDataRefresh();
    } finally {
      setUpdatingInvoiceId(null);
    }
  };

  return (
    <DashboardLayout title="Customers">
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
          <StatCard
            label="Total customers"
            value={customers.length.toString()}
            icon={Users}
            accent="primary"
          />
          <StatCard
            label="VIP members"
            value={vipCustomers.length.toString()}
            icon={Star}
            accent="emerald"
          />
          <StatCard
            label="Outstanding"
            value={currency(totalOutstanding)}
            icon={AlertCircle}
            accent="destructive"
          />
          <StatCard
            label="Avg order value"
            value={currency(avgOrderValue)}
            icon={TrendingUp}
            accent="primary"
          />
        </div>

        {error && (
          <div className="rounded-2xl border border-destructive/20 bg-destructive/5 p-4 text-sm text-destructive">
            {error}
          </div>
        )}

        <div className="grid gap-5 lg:grid-cols-2">
          <PageSection
            id="pending-payments"
            title="Waiting for payment"
            description={`${pending.length} ${pending.length === 1 ? "customer owes" : "customers owe"} ${currency(totalOutstanding)}`}
          >
            {pending.length === 0 ? (
              <div className="text-center py-8 text-sm text-muted-foreground">
                Everyone has paid.
              </div>
            ) : (
              <ul className="-my-1 max-h-[22rem] divide-y divide-border overflow-y-auto pr-1">
                {pending.map((c) => (
                  <li key={c.id} className="flex items-center gap-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{c.name}</div>
                      <div className="text-sm text-muted-foreground">{c.phone || c.email}</div>
                    </div>
                    <div className="font-medium text-destructive">{currency(c.pendingAmount)}</div>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={reminderCustomerId === c.id}
                      onClick={() => void handleSendReminder(c)}
                    >
                      {reminderCustomerId === c.id ? "Sending…" : "Send reminder"}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </PageSection>

          <PageSection title="Latest invoices">
            <div className="-my-1 max-h-[22rem] divide-y divide-border overflow-y-auto pr-1">
              {recentOrders.length === 0 ? (
                <div className="text-center py-8 text-sm text-muted-foreground">
                  No recent orders available.
                </div>
              ) : (
                recentOrders.map((invoice) => (
                  <div key={invoice.id} className="flex items-center gap-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{invoice.customer}</div>
                      <div className="truncate text-sm text-muted-foreground">
                        {invoice.id}, {formatDate(invoice.createdAt)}
                      </div>
                    </div>
                    <PaymentStatusBadge status={invoice.status} />
                    <div className="w-20 text-right font-medium">{currency(invoice.amount)}</div>
                    {invoice.status !== "paid" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={updatingInvoiceId === invoice.id}
                        onClick={() => void handleMarkInvoicePaid(invoice.id)}
                      >
                        Mark paid
                      </Button>
                    )}
                  </div>
                ))
              )}
            </div>
          </PageSection>
        </div>

        <PageSection
          title="All customers"
          description={`${filtered.length} ${filtered.length === 1 ? "customer" : "customers"}`}
          action={
            <Button onClick={openAddCustomer} size="sm">
              <Plus className="mr-2 h-4 w-4" />
              Add Customer
            </Button>
          }
        >
          <div className="relative max-w-sm mb-5">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search customers"
              aria-label="Search customers"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="pl-9"
            />
          </div>

          {loading ? (
            <div className="py-8 text-sm text-muted-foreground">Loading customers…</div>
          ) : customers.length === 0 ? (
            <EmptyState
              icon={Users}
              title="Add your first customer."
              description="Invite your first customer and start building recurring relationships from day one."
              actionLabel="Add Customer"
              onAction={openAddCustomer}
            />
          ) : (
            <div className="-mx-4 md:-mx-5">
              <div className="hidden grid-cols-[minmax(0,2.2fr)_minmax(0,1.6fr)_5rem_6rem_6rem_7rem_7.5rem] gap-4 border-b border-border px-5 pb-2 text-sm text-muted-foreground lg:grid">
                <span>Customer</span>
                <span>Usually buys</span>
                <span className="text-right">Invoices</span>
                <span className="text-right">Billed</span>
                <span className="text-right">Owes</span>
                <span className="text-right">Last paid</span>
                <span className="sr-only">Actions</span>
              </div>
              <ul className="divide-y divide-border">
                {filtered.slice(0, visibleCount).map((customer) => (
                  <li
                    key={customer.id}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 md:px-5 lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1.6fr)_5rem_6rem_6rem_7rem_7.5rem]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="truncate text-base font-medium">{customer.name}</h3>
                        {customer.customerType !== "Regular" && (
                          <StatusBadge
                            status={customer.status as any}
                            label={customer.customerType}
                          />
                        )}
                      </div>
                      <p className="truncate text-sm text-muted-foreground">
                        {customer.phone || customer.email}
                      </p>
                    </div>
                    <div className="hidden min-w-0 truncate text-sm text-muted-foreground lg:block">
                      {customer.favoriteProduct === "N/A" ? "—" : customer.favoriteProduct}
                    </div>
                    <div className="hidden text-right lg:block">{customer.totalPurchases}</div>
                    <div className="hidden text-right lg:block">
                      {currency(customer.totalBilled ?? customer.totalSpent)}
                    </div>
                    <div
                      className={cn(
                        "text-right",
                        customer.pendingAmount > 0
                          ? "font-medium text-destructive"
                          : "text-muted-foreground",
                      )}
                    >
                      <span className="lg:hidden">{customer.pendingAmount > 0 && "Owes "}</span>
                      {customer.pendingAmount > 0 ? currency(customer.pendingAmount) : "Paid up"}
                    </div>
                    <div className="hidden text-right text-sm text-muted-foreground lg:block">
                      {formatDate(customer.lastPaymentDate, "Never")}
                    </div>
                    <div className="col-span-2 -ml-2 flex lg:col-span-1 lg:ml-0 lg:justify-end">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openEditCustomer(customer)}
                        aria-label={`Edit ${customer.name}`}
                      >
                        <Pencil />
                      </Button>
                      {customer.phone && (
                        <Button variant="ghost" size="icon" asChild>
                          <a href={`tel:${customer.phone}`} aria-label={`Call ${customer.name}`}>
                            <Phone />
                          </a>
                        </Button>
                      )}
                      {customer.email && (
                        <Button variant="ghost" size="icon" asChild>
                          <a href={`mailto:${customer.email}`} aria-label={`Email ${customer.name}`}>
                            <Mail />
                          </a>
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              {filtered.length === 0 && (
                <p className="px-5 py-8 text-center text-muted-foreground">
                  No customer matches “{q}”. Check the spelling or add them as a new customer.
                </p>
              )}
              {filtered.length > visibleCount && (
                <div className="px-5 pt-3 text-center">
                  <Button variant="outline" onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}>
                    Show {Math.min(PAGE_SIZE, filtered.length - visibleCount)} more of{" "}
                    {filtered.length - visibleCount}
                  </Button>
                </div>
              )}
            </div>
          )}
        </PageSection>

      </div>
      <SendSmsModal
        open={smsOpen}
        onOpenChange={(v) => setSmsOpen(v)}
        customerName={smsTarget?.name}
        customerPhone={smsTarget?.phone}
      />
      <Dialog open={isCustomerDialogOpen} onOpenChange={setIsCustomerDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingCustomer ? "Edit Customer" : "Add Customer"}</DialogTitle>
            <DialogDescription>
              Keep customer contact details ready for invoices, reminders, and follow-ups.
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={saveCustomer}>
            <div className="space-y-2">
              <Label htmlFor="customer-name">Full Name</Label>
              <Input
                id="customer-name"
                value={form.name}
                onChange={(event) => updateForm("name", event.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="customer-phone">Phone Number</Label>
              <Input
                id="customer-phone"
                inputMode="numeric"
                maxLength={10}
                pattern="[6-9][0-9]{9}"
                placeholder="9876543210"
                value={form.phone}
                onChange={(event) => updateForm("phone", event.target.value.replace(/\D/g, ""))}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="customer-email">Email</Label>
              <Input
                id="customer-email"
                type="email"
                value={form.email}
                onChange={(event) => updateForm("email", event.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="customer-address">Address</Label>
              <Textarea
                id="customer-address"
                value={form.address}
                onChange={(event) => updateForm("address", event.target.value)}
                rows={3}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="customer-gst">GST Number</Label>
              <Input
                id="customer-gst"
                value={form.gstNumber ?? ""}
                onChange={(event) => updateForm("gstNumber", event.target.value.toUpperCase())}
                placeholder="37ABCDE1234F1Z5"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="customer-notes">Notes</Label>
              <Textarea
                id="customer-notes"
                value={form.notes ?? ""}
                onChange={(event) => updateForm("notes", event.target.value)}
                rows={2}
                placeholder="Delivery preferences, credit terms, etc."
              />
            </div>
            {formError && <div className="text-sm text-destructive">{formError}</div>}
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsCustomerDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSaving}>
                {isSaving ? "Saving..." : editingCustomer ? "Save Changes" : "Add Customer"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}

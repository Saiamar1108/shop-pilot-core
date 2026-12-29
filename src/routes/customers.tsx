import { createFileRoute } from "@tanstack/react-router";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronRight, Plus, Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CustomerDetail } from "@/components/customers/CustomerDetail";
import { DashboardLayout } from "@/components/DashboardLayout";
import { CustomerDialog } from "@/components/kit/CustomerDialog";
import { RemindButton } from "@/components/kit/RemindButton";
import { Segmented } from "@/components/kit/Segmented";
import { Ticker } from "@/components/kit/Ticker";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useIsMobile } from "@/hooks/use-mobile";
import { useReminder } from "@/hooks/use-reminder";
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
import { sum, whoOwes, type Debt } from "@/lib/day-book";
import { formatDate } from "@/lib/format-date";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/customers")({
  ssr: false, // the session lives in the browser, so the server cannot check it
  beforeLoad: requireAuth,
  head: () => ({ meta: [{ title: "Customers — ShopPilot AI" }] }),
  component: CustomersPage,
});

type Shop = {
  customers: Customer[];
  invoices: Invoice[];
  products: Product[];
  business: BusinessProfile;
};
type View = "owing" | "all";

const PAGE_SIZE = 30;
const spring = { type: "spring", stiffness: 480, damping: 42 } as const;

const owedFor = (days: number) =>
  days === 0 ? "Since today" : days === 1 ? "For 1 day" : `For ${days} days`;

function CustomersPage() {
  const isPhone = useIsMobile();
  const { reminded, notice, setNotice, remind } = useReminder();
  const [shop, setShop] = useState<Shop | null>(null);
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<View>("owing");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Customer | "new" | null>(null);

  const load = useCallback(async () => {
    try {
      const [customers, invoices, products, settings] = await Promise.all([
        getCustomers(),
        getInvoices(),
        getProducts(),
        getSettings(),
      ]);
      setShop({
        customers,
        invoices: [...invoices].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        products,
        business: settings.business,
      });
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void load();
    const stops = ["customers", "invoices", "products"].map((key) =>
      subscribeToCache(key, () => void load()),
    );
    return () => stops.forEach((stop) => stop());
  }, [load]);

  const book = useMemo(() => {
    const debts = shop ? whoOwes(shop.invoices, new Date()) : [];
    const lastBill = new Map<string, string>();
    for (const invoice of shop?.invoices ?? []) {
      if (!lastBill.has(invoice.customerId)) lastBill.set(invoice.customerId, invoice.createdAt);
    }
    return { debts, debtOf: new Map(debts.map((debt) => [debt.customerId, debt])), lastBill };
  }, [shop]);

  const rows = useMemo(() => {
    if (!shop) return [];
    const text = query.trim().toLowerCase();
    if (view === "owing") {
      return book.debts.flatMap((debt) => {
        const customer = shop.customers.find((item) => item.id === debt.customerId);
        return customer ? [customer] : [];
      });
    }
    return shop.customers
      .filter((customer) =>
        `${customer.name} ${customer.phone} ${customer.email}`.toLowerCase().includes(text),
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [shop, view, query, book]);

  // Wider screens always show someone. Phones open a customer when tapped.
  const chosen =
    shop?.customers.find((customer) => customer.id === chosenId) ?? (isPhone ? undefined : rows[0]);

  const choose = (id: string) => {
    setNotice(null);
    setChosenId(id);
  };
  const remindOne = (debt: Debt | undefined) => {
    if (!debt || !shop) return;
    if (!isPhone) setChosenId(debt.customerId);
    const phone = shop.customers.find((item) => item.id === debt.customerId)?.phone ?? "";
    remind(debt, phone, shop.business);
  };

  const detail = chosen && shop && (
    <CustomerDetail
      key={chosen.id}
      customer={chosen}
      invoices={shop.invoices.filter((invoice) => invoice.customerId === chosen.id)}
      products={shop.products}
      owed={book.debtOf.get(chosen.id)?.amount ?? 0}
      reminded={reminded.has(chosen.id)}
      notice={notice}
      onRemind={() => remindOne(book.debtOf.get(chosen.id))}
      onEdit={() => setEditing(chosen)}
      // Keeps this customer open after they have paid and left the list.
      onPaid={() => {
        setChosenId(chosen.id);
        void load();
      }}
    />
  );

  const editor = editing && (
    <CustomerDialog
      customer={editing === "new" ? undefined : editing}
      name={editing === "new" ? query.trim() : undefined}
      onClose={() => setEditing(null)}
      onSaved={(saved) => {
        setEditing(null);
        if (editing === "new") {
          setView("all");
          setQuery("");
        }
        setShop(
          (current) =>
            current && {
              ...current,
              customers: [saved, ...current.customers.filter((item) => item.id !== saved.id)],
            },
        );
        choose(saved.id);
      }}
    />
  );

  if (!shop) {
    return (
      <DashboardLayout title="Customers">
        {failed ? (
          <div role="alert" className="glass-card mx-auto mt-8 max-w-md rounded-xl p-6 text-center">
            <h2 className="text-lg font-semibold">Your customers did not load</h2>
            <p className="mt-1 text-muted-foreground">Check the connection, then try again.</p>
            <Button className="mt-4 h-11 px-6" onClick={() => void load()}>
              Try again
            </Button>
          </div>
        ) : (
          <div role="status" className="space-y-3">
            <span className="sr-only">Loading your customers…</span>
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

  if (shop.customers.length === 0) {
    return (
      <DashboardLayout title="Customers">
        <div className="glass-card mx-auto mt-8 max-w-md rounded-xl p-6 text-center">
          <h2 className="text-lg font-semibold">No customers yet</h2>
          <p className="mt-1 text-muted-foreground">
            Add the people who buy on credit first. You will see here what each of them owes.
          </p>
          <Button variant="key" className="mt-4 h-11 px-6" onClick={() => setEditing("new")}>
            Add a customer
          </Button>
        </div>
        {editor}
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout title="Customers">
      <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_21rem] xl:grid-cols-[minmax(0,1fr)_25rem]">
        <div className="min-w-0">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 className="text-sm font-normal text-muted-foreground">Still to collect</h2>
              <p className="figure mt-1.5 text-3xl">
                <Ticker text={formatCurrency(sum(book.debts))} settled />
              </p>
            </div>
            <Button variant="outline" className="h-11" onClick={() => setEditing("new")}>
              <Plus aria-hidden /> Add customer
            </Button>
          </div>

          <div className="mt-4 flex flex-col gap-2 lg:flex-row">
            <Segmented
              label="Which customers"
              options={[
                { value: "owing", label: `Owe you (${book.debts.length})` },
                { value: "all", label: `Everyone (${shop.customers.length})` },
              ]}
              value={view}
              onChange={(next) => {
                setView(next);
                setQuery("");
                setLimit(PAGE_SIZE);
              }}
              className="lg:w-72"
            />
            <div className="relative flex-1">
              <Search
                aria-hidden
                className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                type="search"
                aria-label="Find a customer"
                placeholder="Find by name or number"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setLimit(PAGE_SIZE);
                  // Someone being looked up may well owe nothing.
                  if (event.target.value) setView("all");
                }}
                className="h-12 pl-10 text-base md:text-base"
              />
            </div>
          </div>

          {failed && (
            <p role="status" className="mt-3 text-sm text-muted-foreground">
              The connection is down. These are the last figures.
            </p>
          )}
          {isPhone && notice && !chosen && (
            <p role="status" className="mt-3 text-sm text-muted-foreground">
              {notice}
            </p>
          )}

          <ul className="mt-3">
            <AnimatePresence initial={false} mode="popLayout">
              {rows.slice(0, limit).map((customer) => {
                const debt = book.debtOf.get(customer.id);
                const last = book.lastBill.get(customer.id);
                const current = !isPhone && chosen?.id === customer.id;
                return (
                  <motion.li
                    key={customer.id}
                    layout="position"
                    exit={{ opacity: 0, x: 24, transition: { duration: 0.15 } }}
                    transition={spring}
                    className="relative isolate flex min-h-16 items-center gap-3 border-b border-border px-3 py-2 max-md:-mx-4 max-md:px-4"
                  >
                    {current && (
                      <motion.span
                        layoutId="customer-here"
                        aria-hidden
                        className="absolute inset-0 -z-10 rounded-lg bg-accent"
                        transition={spring}
                      />
                    )}
                    {/* The whole row opens the customer. The buttons sit above it. */}
                    <button
                      type="button"
                      aria-label={`Open ${customer.name}`}
                      aria-pressed={current}
                      onClick={() => choose(customer.id)}
                      className="absolute inset-0 rounded-lg transition-colors hover:bg-foreground/[0.03] active:bg-foreground/[0.06]"
                    />
                    <span className="pointer-events-none min-w-0 flex-1">
                      <span className="block truncate font-medium">{customer.name}</span>
                      <span className="block truncate text-sm text-muted-foreground">
                        {debt
                          ? owedFor(debt.days)
                          : last
                            ? `Last bill ${formatDate(last)}`
                            : "No bills yet"}
                      </span>
                    </span>
                    <span
                      className={cn(
                        "pointer-events-none flex justify-end",
                        debt ? "font-semibold" : "text-sm text-muted-foreground",
                      )}
                    >
                      {debt ? <Ticker text={formatCurrency(debt.amount)} settled /> : "Paid up"}
                    </span>
                    {debt && view === "owing" ? (
                      <RemindButton
                        name={customer.name}
                        done={reminded.has(customer.id)}
                        onClick={() => remindOne(debt)}
                        className="relative"
                      />
                    ) : (
                      <ChevronRight
                        aria-hidden
                        className="pointer-events-none h-4 w-4 shrink-0 text-muted-foreground"
                      />
                    )}
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>

          {rows.length === 0 &&
            (view === "owing" ? (
              <p className="py-10 text-center text-muted-foreground">Everyone has paid.</p>
            ) : (
              <div className="py-10 text-center">
                <p className="text-muted-foreground">No customer matches “{query.trim()}”.</p>
                <Button variant="outline" className="mt-3 h-11" onClick={() => setEditing("new")}>
                  Add “{query.trim()}”
                </Button>
              </div>
            ))}
          {rows.length > limit && (
            <Button
              variant="outline"
              className="mt-4 h-11 w-full"
              onClick={() => setLimit((current) => current + PAGE_SIZE)}
            >
              Show {Math.min(PAGE_SIZE, rows.length - limit)} more
            </Button>
          )}
        </div>

        {!isPhone && detail && (
          <aside
            aria-label="Customer"
            className="glass-card sticky top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto rounded-xl p-5"
          >
            <motion.div
              key={chosen.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, ease: "easeOut" }}
            >
              {detail}
            </motion.div>
          </aside>
        )}
      </div>

      {isPhone && (
        <Drawer
          open={Boolean(chosen)}
          onOpenChange={(open) => !open && setChosenId(null)}
          shouldScaleBackground={false}
        >
          <DrawerContent className="max-h-[92dvh] rounded-t-2xl" aria-describedby={undefined}>
            <DrawerTitle className="sr-only">{chosen?.name ?? "Customer"}</DrawerTitle>
            <div className="overflow-y-auto px-4 pb-8 pt-4">{detail}</div>
          </DrawerContent>
        </Drawer>
      )}
      {editor}
    </DashboardLayout>
  );
}

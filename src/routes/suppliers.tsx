import { createFileRoute } from "@tanstack/react-router";
import { AnimatePresence } from "framer-motion";
import { ChevronRight, Plus, Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { OpenRow } from "@/components/kit/OpenRow";
import { SidePanel } from "@/components/kit/SidePanel";
import { SupplierDetail } from "@/components/suppliers/SupplierDetail";
import { SupplierDialog } from "@/components/suppliers/SupplierDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  getInvoices,
  getProducts,
  getPurchaseOrders,
  getSuppliers,
  type Product,
  type PurchaseOrder,
  type Supplier,
  type Invoice,
} from "@/lib/api";
import { subscribeToCache } from "@/lib/apiCache";
import { requireAuth } from "@/lib/auth-guard";
import { runningLow } from "@/lib/day-book";
import { isOpen, stateOf } from "@/lib/orders";
import { idOf, keepBasket, keptBasket, onOrder, suggestedQty, supplierFor } from "@/lib/reorder";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/suppliers")({
  ssr: false, // the session lives in the browser, so the server cannot check it
  beforeLoad: requireAuth,
  // ?open=<supplier id> opens that supplier
  validateSearch: (search: Record<string, unknown>): { open?: string } =>
    typeof search.open === "string" ? { open: search.open } : {},
  head: () => ({ meta: [{ title: "Suppliers — ShopPilot AI" }] }),
  component: SuppliersPage,
});

type Shop = {
  suppliers: Supplier[];
  orders: PurchaseOrder[];
  products: Product[];
  invoices: Invoice[];
};

function SuppliersPage() {
  const isPhone = useIsMobile();
  const { open } = Route.useSearch();
  const navigate = Route.useNavigate();
  const [shop, setShop] = useState<Shop | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Supplier | "new" | null>(null);

  const load = useCallback(async () => {
    try {
      const [suppliers, orders, products, invoices] = await Promise.all([
        getSuppliers(),
        getPurchaseOrders(),
        getProducts(),
        getInvoices(),
      ]);
      setShop({
        suppliers,
        orders: [...orders].sort((a, b) =>
          String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")),
        ),
        products,
        invoices,
      });
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void load();
    const stops = ["suppliers", "purchaseOrders", "products"].map((key) =>
      subscribeToCache(key, () => void load()),
    );
    return () => stops.forEach((stop) => stop());
  }, [load]);

  useEffect(() => {
    if (!open || !shop) return;
    setChosenId(open);
    void navigate({ search: {}, replace: true });
  }, [open, shop, navigate]);

  // What each supplier brings, their orders, and which of their products need ordering.
  const book = useMemo(() => {
    const now = new Date();
    const coming = onOrder(shop?.orders ?? []);
    const lowIds = new Set(
      runningLow(shop?.products ?? [], shop?.invoices ?? [], now)
        .map((item) => item.productId)
        .filter((id) => !coming.has(id)),
    );
    const bring = new Map<string, Product[]>();
    for (const product of shop?.products ?? []) {
      const id = idOf(supplierFor(product, shop?.suppliers ?? []));
      if (id) bring.set(id, [...(bring.get(id) ?? []), product]);
    }
    return { now, lowIds, bring };
  }, [shop]);
  const ordersOf = (id: string) =>
    (shop?.orders ?? []).filter((order) => idOf(order.supplier) === id);
  const lowOf = (id: string) =>
    (book.bring.get(id) ?? []).filter((product) => book.lowIds.has(product.id));

  const rows = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return (shop?.suppliers ?? [])
      .filter((supplier) => {
        const text = [
          supplier.supplierName,
          supplier.contactPerson,
          supplier.mobileNumber,
          supplier.city,
          ...(book.bring.get(idOf(supplier)) ?? []).map((product) => product.name),
        ]
          .join(" ")
          .toLowerCase();
        return words.every((word) => text.includes(word));
      })
      .sort(
        (a, b) =>
          Number(b.isActive) - Number(a.isActive) || a.supplierName.localeCompare(b.supplierName),
      );
  }, [shop, query, book]);

  const editor = editing && (
    <SupplierDialog
      supplier={editing === "new" ? undefined : editing}
      name={editing === "new" ? query.trim() : undefined}
      onClose={() => setEditing(null)}
      onSaved={(saved) => {
        setEditing(null);
        setQuery("");
        setChosenId(idOf(saved));
        void load();
      }}
    />
  );

  if (!shop) {
    return (
      <DashboardLayout title="Suppliers">
        {failed ? (
          <div role="alert" className="glass-card mx-auto mt-8 max-w-md rounded-xl p-6 text-center">
            <h2 className="text-lg font-semibold">Your suppliers did not load</h2>
            <p className="mt-1 text-muted-foreground">Check the connection, then try again.</p>
            <Button className="mt-4 h-11 px-6" onClick={() => void load()}>
              Try again
            </Button>
          </div>
        ) : (
          <div role="status" className="space-y-3">
            <span className="sr-only">Loading your suppliers…</span>
            <Skeleton className="h-12" />
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} className="h-16" />
            ))}
          </div>
        )}
      </DashboardLayout>
    );
  }

  if (shop.suppliers.length === 0) {
    return (
      <DashboardLayout title="Suppliers">
        <div className="glass-card mx-auto mt-8 max-w-md rounded-xl p-6 text-center">
          <h2 className="text-lg font-semibold">No suppliers yet</h2>
          <p className="mt-1 text-muted-foreground">
            Add who you buy from. A name and a phone number is enough to send them orders on
            WhatsApp.
          </p>
          <Button variant="key" className="mt-4 h-11 px-6" onClick={() => setEditing("new")}>
            Add a supplier
          </Button>
        </div>
        {editor}
      </DashboardLayout>
    );
  }

  // Wider screens always show a supplier. Phones open one when tapped.
  const chosen =
    shop.suppliers.find((supplier) => idOf(supplier) === chosenId) ??
    (isPhone ? undefined : rows[0]);

  return (
    <DashboardLayout title="Suppliers">
      <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_21rem] xl:grid-cols-[minmax(0,1fr)_25rem]">
        <div className="min-w-0">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search
                aria-hidden
                className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                type="search"
                aria-label="Find a supplier"
                placeholder="Name or product"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="h-12 pl-10 text-base md:text-base"
              />
            </div>
            <Button variant="outline" className="h-12" onClick={() => setEditing("new")}>
              <Plus aria-hidden /> Add <span className="max-sm:sr-only">supplier</span>
            </Button>
          </div>

          {failed && (
            <p role="status" className="mt-3 text-sm text-muted-foreground">
              The connection is down. This is the last list.
            </p>
          )}

          <ul className="mt-3">
            <AnimatePresence initial={false} mode="popLayout">
              {rows.map((supplier) => {
                const id = idOf(supplier);
                const waiting = ordersOf(id).filter(isOpen);
                const late = waiting.some((order) => stateOf(order, book.now).late);
                const low = lowOf(id).length;
                const note = !supplier.isActive
                  ? "Not used"
                  : late
                    ? "Order late"
                    : low > 0
                      ? `${low} running low`
                      : waiting.length > 0
                        ? waiting.length === 1
                          ? "1 order open"
                          : `${waiting.length} orders open`
                        : "";
                return (
                  <OpenRow
                    key={id}
                    label={`Open ${supplier.supplierName}`}
                    group="supplier-here"
                    current={!isPhone && chosen !== undefined && idOf(chosen) === id}
                    onOpen={() => setChosenId(id)}
                  >
                    <span className="pointer-events-none min-w-0 flex-1">
                      <span
                        className={cn(
                          "block truncate font-medium",
                          !supplier.isActive && "text-muted-foreground",
                        )}
                      >
                        {supplier.supplierName}
                      </span>
                      <span className="block truncate text-sm text-muted-foreground">
                        {(book.bring.get(id) ?? []).map((product) => product.name).join(", ") ||
                          supplier.contactPerson ||
                          "Nothing ordered yet"}
                      </span>
                    </span>
                    <span
                      className={cn(
                        "pointer-events-none shrink-0 text-sm",
                        supplier.isActive && (late || low > 0)
                          ? "text-tint-foreground"
                          : "text-muted-foreground",
                      )}
                    >
                      {note}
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
          {rows.length === 0 && (
            <div className="py-10 text-center">
              <p className="text-muted-foreground">No supplier matches “{query.trim()}”.</p>
              <Button variant="outline" className="mt-3 h-11" onClick={() => setEditing("new")}>
                Add “{query.trim()}”
              </Button>
            </div>
          )}
        </div>

        <SidePanel
          isPhone={isPhone}
          label={chosen?.supplierName ?? "Supplier"}
          id={chosen && idOf(chosen)}
          onClose={() => setChosenId(null)}
        >
          {chosen && (
            <SupplierDetail
              key={idOf(chosen)}
              supplier={chosen}
              orders={ordersOf(idOf(chosen))}
              products={book.bring.get(idOf(chosen)) ?? []}
              low={lowOf(idOf(chosen))}
              onOrder={() => {
                const basket = { ...keptBasket() };
                for (const product of lowOf(idOf(chosen))) {
                  basket[product.id] ??= {
                    qty: suggestedQty(product),
                    supplierId: idOf(chosen),
                  };
                }
                keepBasket(basket);
                void navigate({ to: "/purchase-orders", search: { review: true } });
              }}
              onEdit={() => setEditing(chosen)}
              onChanged={() => {
                setChosenId(idOf(chosen));
                void load();
              }}
              onDeleted={() => {
                setChosenId(null);
                void load();
              }}
            />
          )}
        </SidePanel>
      </div>
      {editor}
    </DashboardLayout>
  );
}

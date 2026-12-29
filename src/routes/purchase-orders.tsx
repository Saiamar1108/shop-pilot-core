import { createFileRoute } from "@tanstack/react-router";
import { AnimatePresence } from "framer-motion";
import { ChevronRight, Plus, Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { OpenRow } from "@/components/kit/OpenRow";
import { Segmented } from "@/components/kit/Segmented";
import { SidePanel } from "@/components/kit/SidePanel";
import { Ticker } from "@/components/kit/Ticker";
import { OrderDetail } from "@/components/orders/OrderDetail";
import { OrderReview } from "@/components/orders/OrderReview";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useBasket } from "@/hooks/use-basket";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  getInvoices,
  getProducts,
  getPurchaseOrders,
  getSettings,
  getSuppliers,
  type BusinessProfile,
  type Invoice,
  type Product,
  type PurchaseOrder,
  type Supplier,
} from "@/lib/api";
import { subscribeToCache } from "@/lib/apiCache";
import { requireAuth } from "@/lib/auth-guard";
import { formatCurrency } from "@/lib/currency";
import { runningLow } from "@/lib/day-book";
import { openOrders, stateOf, stillToCome } from "@/lib/orders";
import { idOf, onOrder } from "@/lib/reorder";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/purchase-orders")({
  ssr: false, // the session lives in the browser, so the server cannot check it
  beforeLoad: requireAuth,
  // ?open=<order id> opens that order. ?review=true opens the order being put together.
  validateSearch: (search: Record<string, unknown>): { open?: string; review?: boolean } => ({
    ...(typeof search.open === "string" && { open: search.open }),
    ...(search.review === true && { review: true }),
  }),
  head: () => ({ meta: [{ title: "Purchase orders — ShopPilot AI" }] }),
  component: PurchaseOrdersPage,
});

type Shop = {
  orders: PurchaseOrder[];
  suppliers: Supplier[];
  products: Product[];
  invoices: Invoice[];
  business: BusinessProfile;
};

const PAGE_SIZE = 30;

function PurchaseOrdersPage() {
  const isPhone = useIsMobile();
  const { open, review } = Route.useSearch();
  const navigate = Route.useNavigate();
  const [shop, setShop] = useState<Shop | null>(null);
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<"open" | "all">("open");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [basket, setBasket] = useBasket();
  const [reviewing, setReviewing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [orders, suppliers, products, invoices, settings] = await Promise.all([
        getPurchaseOrders(),
        getSuppliers(),
        getProducts(),
        getInvoices(),
        getSettings(),
      ]);
      setShop({ orders, suppliers, products, invoices, business: settings.business });
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void load();
    const stops = ["purchaseOrders", "suppliers", "products"].map((key) =>
      subscribeToCache(key, () => void load()),
    );
    return () => stops.forEach((stop) => stop());
  }, [load]);

  useEffect(() => {
    if (!shop || (!open && !review)) return;
    if (open) setChosenId(open);
    if (review) setReviewing(true);
    void navigate({ search: {}, replace: true });
  }, [open, review, shop, navigate]);

  const book = useMemo(() => {
    const now = new Date();
    const orders = shop?.orders ?? [];
    const waiting = openOrders(orders, now);
    const coming = onOrder(orders);
    return {
      now,
      waiting,
      coming: waiting.reduce((sum, order) => sum + stillToCome(order), 0),
      low: runningLow(shop?.products ?? [], shop?.invoices ?? [], now).flatMap((item) =>
        coming.has(item.productId)
          ? []
          : (shop?.products.find((product) => product.id === item.productId) ?? []),
      ),
    };
  }, [shop]);

  const rows = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const all =
      view === "open"
        ? book.waiting
        : [...(shop?.orders ?? [])].sort((a, b) =>
            String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")),
          );
    return all.filter((order) => {
      const text = [
        order.supplierName,
        order.purchaseOrderNumber,
        ...order.items.map((item) => item.productName),
      ]
        .join(" ")
        .toLowerCase();
      return words.every((word) => text.includes(word));
    });
  }, [shop, book, view, query]);

  const reviewer = reviewing && shop && (
    <OrderReview
      basket={basket}
      products={shop.products}
      suppliers={shop.suppliers.filter((supplier) => supplier.isActive)}
      knownOrders={shop.orders}
      low={book.low}
      shopName={shop.business.storeName || "our shop"}
      onBasket={setBasket}
      onPlaced={() => void load()}
      onClose={() => setReviewing(false)}
    />
  );

  if (!shop) {
    return (
      <DashboardLayout title="Purchase orders">
        {failed ? (
          <div role="alert" className="glass-card mx-auto mt-8 max-w-md rounded-xl p-6 text-center">
            <h2 className="text-lg font-semibold">Your orders did not load</h2>
            <p className="mt-1 text-muted-foreground">Check the connection, then try again.</p>
            <Button className="mt-4 h-11 px-6" onClick={() => void load()}>
              Try again
            </Button>
          </div>
        ) : (
          <div role="status" className="space-y-3">
            <span className="sr-only">Loading your orders…</span>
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

  if (shop.orders.length === 0) {
    return (
      <DashboardLayout title="Purchase orders">
        <div className="glass-card mx-auto mt-8 max-w-md rounded-xl p-6 text-center">
          <h2 className="text-lg font-semibold">No orders yet</h2>
          <p className="mt-1 text-muted-foreground">
            Pick what you need and send it to your suppliers on WhatsApp. When it arrives, one tap
            adds it to your stock.
          </p>
          <Button variant="key" className="mt-4 h-11 px-6" onClick={() => setReviewing(true)}>
            Start an order
          </Button>
        </div>
        {reviewer}
      </DashboardLayout>
    );
  }

  // Wider screens always show an order. Phones open one when tapped.
  const chosen =
    shop.orders.find((order) => idOf(order) === chosenId) ?? (isPhone ? undefined : rows[0]);
  const picked = Object.keys(basket).length;

  return (
    <DashboardLayout title="Purchase orders">
      <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_21rem] xl:grid-cols-[minmax(0,1fr)_25rem]">
        <div className="min-w-0">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 className="text-sm font-normal text-muted-foreground">Still to arrive</h2>
              <p className="figure mt-1.5 text-3xl">
                <Ticker text={formatCurrency(book.coming)} settled />
              </p>
            </div>
            <Button variant="outline" className="h-11" onClick={() => setReviewing(true)}>
              {picked > 0 ? (
                `Finish order (${picked})`
              ) : (
                <>
                  <Plus aria-hidden /> New order
                </>
              )}
            </Button>
          </div>

          <div className="mt-4 flex flex-col gap-2 xl:flex-row">
            <Segmented
              label="Which orders"
              options={[
                { value: "open", label: `Open (${book.waiting.length})` },
                { value: "all", label: `All (${shop.orders.length})` },
              ]}
              value={view}
              onChange={(next) => {
                setView(next);
                setQuery("");
                setLimit(PAGE_SIZE);
              }}
              className="xl:w-64"
            />
            <div className="relative flex-1">
              <Search
                aria-hidden
                className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                type="search"
                aria-label="Find an order"
                placeholder="Supplier, number or product"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setLimit(PAGE_SIZE);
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

          <ul className="mt-3">
            <AnimatePresence initial={false} mode="popLayout">
              {rows.slice(0, limit).map((order) => {
                const id = idOf(order);
                const state = stateOf(order, book.now);
                return (
                  <OpenRow
                    key={id}
                    label={`Open ${order.purchaseOrderNumber}, ${order.supplierName}`}
                    group="order-here"
                    current={!isPhone && chosen !== undefined && idOf(chosen) === id}
                    onOpen={() => setChosenId(id)}
                  >
                    <span className="pointer-events-none min-w-0 flex-1">
                      <span className="block truncate font-medium">{order.supplierName}</span>
                      <span className="block truncate text-sm text-muted-foreground">
                        {order.purchaseOrderNumber},{" "}
                        {order.items.length === 1
                          ? order.items[0].productName
                          : `${order.items.length} products`}
                      </span>
                    </span>
                    <span className="pointer-events-none text-right">
                      <span className="block font-semibold">
                        {formatCurrency(order.totalAmount)}
                      </span>
                      <span
                        className={cn(
                          "block text-sm",
                          state.late || state.kind === "draft"
                            ? "text-tint-foreground"
                            : "text-muted-foreground",
                        )}
                      >
                        {state.label}
                      </span>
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
            <p className="py-10 text-center text-muted-foreground">
              {query.trim() ? `No order matches “${query.trim()}”.` : "Everything has arrived."}
            </p>
          )}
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

        <SidePanel
          isPhone={isPhone}
          label={chosen ? `Order ${chosen.purchaseOrderNumber}` : "Order"}
          id={chosen && idOf(chosen)}
          onClose={() => setChosenId(null)}
        >
          {chosen && (
            <OrderDetail
              key={idOf(chosen)}
              order={chosen}
              supplier={shop.suppliers.find((item) => idOf(item) === idOf(chosen.supplier))}
              business={shop.business}
              onChanged={() => {
                setChosenId(idOf(chosen));
                void load();
              }}
              onAgain={() => {
                setBasket((current) => ({
                  ...current,
                  ...Object.fromEntries(
                    chosen.items
                      .filter((item) =>
                        shop.products.some((product) => product.id === idOf(item.product)),
                      )
                      .map((item) => [
                        idOf(item.product),
                        { qty: item.quantity, supplierId: idOf(chosen.supplier) },
                      ]),
                  ),
                }));
                if (isPhone) setChosenId(null);
                setReviewing(true);
              }}
            />
          )}
        </SidePanel>
      </div>
      {reviewer}
    </DashboardLayout>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronRight, Plus, Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { ProductDetail } from "@/components/inventory/ProductDetail";
import { ProductDialog } from "@/components/inventory/ProductDialog";
import { OpenRow } from "@/components/kit/OpenRow";
import { Segmented } from "@/components/kit/Segmented";
import { SidePanel } from "@/components/kit/SidePanel";
import { Ticker } from "@/components/kit/Ticker";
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
import { daysLeft, runningLow, soldLately } from "@/lib/day-book";
import { getDaysUntilExpiry } from "@/lib/inventory";
import { groupBySupplier, onOrder, suggestedQty, supplierFor } from "@/lib/reorder";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/inventory")({
  ssr: false, // the session lives in the browser, so the server cannot check it
  beforeLoad: requireAuth,
  // ?reorder=<product id> arrives with that product already in the order
  // ?open=<product id> opens that product
  validateSearch: (search: Record<string, unknown>): { reorder?: string; open?: string } => ({
    ...(typeof search.reorder === "string" && { reorder: search.reorder }),
    ...(typeof search.open === "string" && { open: search.open }),
  }),
  head: () => ({ meta: [{ title: "Inventory — ShopPilot AI" }] }),
  component: InventoryPage,
});

type Shop = {
  products: Product[];
  invoices: Invoice[];
  suppliers: Supplier[];
  orders: PurchaseOrder[];
  business: BusinessProfile;
};
type View = "low" | "expiring" | "all";

const PAGE_SIZE = 30;
const EXPIRY_WARNING_DAYS = 30;
const dayCount = (days: number) => (days === 1 ? "1 day" : `${days} days`);

function expiryNote(days: number) {
  if (days < 0) return "Expired";
  return days === 0 ? "Expires today" : `Expires in ${dayCount(days)}`;
}

function InventoryPage() {
  const isPhone = useIsMobile();
  const { reorder, open } = Route.useSearch();
  const navigate = Route.useNavigate();
  const [shop, setShop] = useState<Shop | null>(null);
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<View>("low");
  const [category, setCategory] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Product | "new" | null>(null);
  const [basket, setBasket] = useBasket();
  const [reviewing, setReviewing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [products, invoices, suppliers, orders, settings] = await Promise.all([
        getProducts(),
        getInvoices(),
        getSuppliers(),
        getPurchaseOrders(),
        getSettings(),
      ]);
      setShop({
        products,
        invoices,
        suppliers: suppliers.filter((supplier) => supplier.isActive),
        orders,
        business: settings.business,
      });
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void load();
    const stops = ["products", "invoices", "suppliers", "purchaseOrders"].map((key) =>
      subscribeToCache(key, () => void load()),
    );
    return () => stops.forEach((stop) => stop());
  }, [load]);

  const book = useMemo(() => {
    const now = new Date();
    const products = shop?.products ?? [];
    const sold = soldLately(shop?.invoices ?? [], now);
    return {
      sold,
      low: runningLow(products, shop?.invoices ?? [], now),
      expiring: products
        .flatMap((product) => {
          const days = getDaysUntilExpiry(product.expiryDate);
          return days !== null && days <= EXPIRY_WARNING_DAYS && product.stock > 0
            ? [{ product, days }]
            : [];
        })
        .sort((a, b) => a.days - b.days),
      coming: onOrder(shop?.orders ?? []),
      categories: [...new Set(products.map((product) => product.category))].sort(),
      worth: products.reduce((sum, item) => sum + item.stock * (item.costPrice ?? 0), 0),
    };
  }, [shop]);

  const rows = useMemo(() => {
    if (!shop) return [];
    if (view === "low") {
      return book.low.flatMap((item) => shop.products.find((p) => p.id === item.productId) ?? []);
    }
    if (view === "expiring") return book.expiring.map((item) => item.product);
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return shop.products
      .filter((product) => {
        const text =
          `${product.name} ${product.sku} ${product.barcode} ${product.category}`.toLowerCase();
        return (
          (!category || product.category === category) && words.every((word) => text.includes(word))
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [shop, view, query, category, book]);

  const setInBasket = (product: Product, wanted: boolean) =>
    setBasket((current) => {
      if (wanted) return { ...current, [product.id]: { qty: suggestedQty(product) } };
      const { [product.id]: _removed, ...rest } = current;
      return rest;
    });

  useEffect(() => {
    if ((!reorder && !open) || !shop) return;
    if (open) setChosenId(open);
    const product = shop.products.find((item) => item.id === reorder);
    if (product) setInBasket(product, true);
    void navigate({ search: {}, replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reorder, open, shop]);

  const show = (next: View) => {
    setView(next);
    setLimit(PAGE_SIZE);
    setCategory(null);
    setQuery("");
  };

  // Wider screens always show something. Phones open a product when tapped.
  const chosen =
    shop?.products.find((product) => product.id === chosenId) ?? (isPhone ? undefined : rows[0]);

  const editor = editing && shop && (
    <ProductDialog
      product={editing === "new" ? undefined : editing}
      name={editing === "new" ? query.trim() : undefined}
      categories={book.categories}
      suppliers={shop.suppliers}
      onClose={() => setEditing(null)}
      onSaved={(saved) => {
        setEditing(null);
        if (editing === "new") show("all");
        setChosenId(saved.id);
        void load();
      }}
    />
  );

  if (!shop) {
    return (
      <DashboardLayout title="Inventory">
        {failed ? (
          <div role="alert" className="glass-card mx-auto mt-8 max-w-md rounded-xl p-6 text-center">
            <h2 className="text-lg font-semibold">Your products did not load</h2>
            <p className="mt-1 text-muted-foreground">Check the connection, then try again.</p>
            <Button className="mt-4 h-11 px-6" onClick={() => void load()}>
              Try again
            </Button>
          </div>
        ) : (
          <div role="status" className="space-y-3">
            <span className="sr-only">Loading your products…</span>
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

  if (shop.products.length === 0) {
    return (
      <DashboardLayout title="Inventory">
        <div className="glass-card mx-auto mt-8 max-w-md rounded-xl p-6 text-center">
          <h2 className="text-lg font-semibold">No products yet</h2>
          <p className="mt-1 text-muted-foreground">
            Start with the five things you sell most. A name, two prices and a count is enough.
          </p>
          <Button variant="key" className="mt-4 h-11 px-6" onClick={() => setEditing("new")}>
            Add a product
          </Button>
        </div>
        {editor}
      </DashboardLayout>
    );
  }

  const picked = Object.keys(basket).filter((id) => shop.products.some((item) => item.id === id));
  const waiting = book.low.filter(
    (item) => !basket[item.productId] && !book.coming.has(item.productId),
  );
  const pickedTotal = groupBySupplier(basket, shop.products, shop.suppliers).orders.reduce(
    (sum, order) => sum + order.total,
    0,
  );

  return (
    <DashboardLayout title="Inventory">
      <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_21rem] xl:grid-cols-[minmax(0,1fr)_25rem]">
        <div className="min-w-0">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 className="text-sm font-normal text-muted-foreground">Stock at cost price</h2>
              <p className="figure mt-1.5 text-3xl">
                <Ticker text={formatCurrency(Math.round(book.worth))} settled />
              </p>
            </div>
            <Button variant="outline" className="h-11" onClick={() => setEditing("new")}>
              <Plus aria-hidden /> Add product
            </Button>
          </div>

          <div className="mt-4 flex flex-col gap-2 xl:flex-row">
            <Segmented
              label="Which products"
              options={[
                { value: "low", label: `Low (${book.low.length})` },
                ...(book.expiring.length > 0
                  ? [{ value: "expiring" as const, label: `Expiring (${book.expiring.length})` }]
                  : []),
                { value: "all", label: `All (${shop.products.length})` },
              ]}
              value={view}
              onChange={show}
              className="xl:w-80"
            />
            <div className="relative flex-1">
              <Search
                aria-hidden
                className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                type="search"
                aria-label="Find a product"
                placeholder="Find by name or barcode"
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

          {view === "all" && !query && book.categories.length > 1 && (
            <div
              role="group"
              aria-label="Category"
              className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0"
            >
              {[null, ...book.categories].map((item) => (
                <Button
                  key={item ?? "every"}
                  variant={category === item ? "default" : "outline"}
                  aria-pressed={category === item}
                  className="h-11 shrink-0 pointer-fine:h-9"
                  onClick={() => {
                    setCategory(item);
                    setLimit(PAGE_SIZE);
                  }}
                >
                  {item ?? "Every category"}
                </Button>
              ))}
            </div>
          )}

          {failed && (
            <p role="status" className="mt-3 text-sm text-muted-foreground">
              The connection is down. These are the last figures.
            </p>
          )}
          {view === "low" && waiting.length > 1 && (
            <Button
              variant="secondary"
              className="mt-3 h-11 w-full"
              onClick={() =>
                setBasket((current) => {
                  const next = { ...current };
                  for (const item of waiting) {
                    const product = shop.products.find((other) => other.id === item.productId);
                    if (product) next[product.id] = { qty: suggestedQty(product) };
                  }
                  return next;
                })
              }
            >
              Reorder all {waiting.length}
            </Button>
          )}

          <ul className="mt-3">
            <AnimatePresence initial={false} mode="popLayout">
              {rows.slice(0, limit).map((product) => {
                const left = daysLeft(product.stock, book.sold.get(product.id) ?? 0);
                const coming = book.coming.get(product.id) ?? 0;
                const isLow = product.stock <= (product.minStock ?? 10);
                const inOrder = Boolean(basket[product.id]);
                const note =
                  view === "expiring"
                    ? expiryNote(getDaysUntilExpiry(product.expiryDate) ?? 0)
                    : view === "all"
                      ? formatCurrency(product.price)
                      : product.stock <= 0
                        ? "Sold out"
                        : left === null
                          ? "Sells slowly"
                          : `About ${dayCount(left)} left`;
                return (
                  <OpenRow
                    key={product.id}
                    label={`Open ${product.name}`}
                    group="product-here"
                    current={!isPhone && chosen?.id === product.id}
                    onOpen={() => setChosenId(product.id)}
                  >
                    <span className="pointer-events-none min-w-0 flex-1">
                      <span className="line-clamp-2 font-medium leading-snug">{product.name}</span>
                      <span
                        className={cn(
                          "block truncate text-sm",
                          view === "low" && product.stock <= 0
                            ? "text-tint-foreground"
                            : "text-muted-foreground",
                        )}
                      >
                        {note}
                        {coming > 0 && `, ${coming} on order`}
                      </span>
                    </span>
                    <span
                      className={cn(
                        "pointer-events-none flex items-baseline gap-1 font-semibold",
                        isLow && "text-tint-foreground",
                      )}
                    >
                      <Ticker text={String(product.stock)} settled />
                      <span className="text-sm font-normal text-muted-foreground">left</span>
                    </span>
                    {view === "low" && (coming === 0 || inOrder) ? (
                      <Button
                        variant={inOrder ? "secondary" : "outline"}
                        className="relative h-11 w-[6.5rem] pointer-fine:h-9"
                        aria-pressed={inOrder}
                        aria-label={
                          inOrder
                            ? `Take ${product.name} out of the order`
                            : `Reorder ${product.name}`
                        }
                        onClick={() => setInBasket(product, !inOrder)}
                      >
                        {inOrder ? (
                          <motion.span
                            initial={{ opacity: 0, scale: 0.7 }}
                            animate={{ opacity: 1, scale: 1 }}
                            transition={{ type: "spring", stiffness: 480, damping: 42 }}
                            className="flex items-center gap-1.5"
                          >
                            <Check aria-hidden /> Added
                          </motion.span>
                        ) : (
                          "Reorder"
                        )}
                      </Button>
                    ) : (
                      <ChevronRight
                        aria-hidden
                        className="pointer-events-none h-4 w-4 shrink-0 text-muted-foreground"
                      />
                    )}
                  </OpenRow>
                );
              })}
            </AnimatePresence>
          </ul>

          {rows.length === 0 &&
            (view === "all" ? (
              <div className="py-10 text-center">
                <p className="text-muted-foreground">No product matches “{query.trim()}”.</p>
                <Button variant="outline" className="mt-3 h-11" onClick={() => setEditing("new")}>
                  Add “{query.trim()}”
                </Button>
              </div>
            ) : (
              <p className="py-10 text-center text-muted-foreground">
                {view === "low" ? "Every product has enough stock." : "Nothing expires soon."}
              </p>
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

          <AnimatePresence>
            {picked.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 24 }}
                transition={{ type: "spring", stiffness: 420, damping: 36 }}
                className="sticky bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-10 mt-4 flex items-center justify-between gap-3 rounded-xl bg-primary py-2 pl-4 pr-2 text-primary-foreground shadow-lg lg:bottom-4"
              >
                <span className="flex items-baseline gap-1 text-sm">
                  <Ticker text={String(picked.length)} settled className="font-semibold" />
                  {picked.length === 1 ? "product" : "products"},
                  <Ticker
                    text={formatCurrency(Math.round(pickedTotal))}
                    settled
                    className="font-semibold"
                  />
                </span>
                <Button variant="key" className="h-11 px-4" onClick={() => setReviewing(true)}>
                  Review order
                </Button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <SidePanel
          isPhone={isPhone}
          label={chosen?.name ?? "Product"}
          id={chosen?.id}
          onClose={() => setChosenId(null)}
        >
          {chosen && (
            <ProductDetail
              key={chosen.id}
              product={chosen}
              days={daysLeft(chosen.stock, book.sold.get(chosen.id) ?? 0)}
              sold={book.sold.get(chosen.id) ?? 0}
              coming={book.coming.get(chosen.id) ?? 0}
              supplierName={supplierFor(chosen, shop.suppliers)?.supplierName}
              inOrder={Boolean(basket[chosen.id])}
              onReorder={() => setInBasket(chosen, !basket[chosen.id])}
              onEdit={() => setEditing(chosen)}
              onChanged={() => {
                setChosenId(chosen.id);
                void load();
              }}
              onDeleted={() => {
                setInBasket(chosen, false);
                setChosenId(null);
                void load();
              }}
            />
          )}
        </SidePanel>
      </div>

      {editor}
      {reviewing && (
        <OrderReview
          basket={basket}
          products={shop.products}
          suppliers={shop.suppliers}
          knownOrders={shop.orders}
          low={waiting.flatMap(
            (item) => shop.products.find((product) => product.id === item.productId) ?? [],
          )}
          shopName={shop.business.storeName || "our shop"}
          onBasket={setBasket}
          onPlaced={() => void load()}
          onClose={() => setReviewing(false)}
        />
      )}
    </DashboardLayout>
  );
}

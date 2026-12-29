import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Loader2, Plus } from "lucide-react";
import { useRef, useState } from "react";
import { PickDialog } from "@/components/kit/PickDialog";
import { Popup } from "@/components/kit/Popup";
import { Stepper } from "@/components/kit/Stepper";
import { Ticker } from "@/components/kit/Ticker";
import { SendOrder } from "@/components/orders/SendOrder";
import { Button } from "@/components/ui/button";
import {
  createPurchaseOrders,
  getPurchaseOrders,
  type Product,
  type PurchaseOrder,
  type Supplier,
} from "@/lib/api";
import { invalidateCache } from "@/lib/apiCache";
import { formatCurrency } from "@/lib/currency";
import { errorText, noReply } from "@/lib/error-text";
import {
  findSaved,
  groupBySupplier,
  idOf,
  suggestedQty,
  type Basket,
  type SupplierOrder,
} from "@/lib/reorder";

const MOST = 9999;

type Placed = SupplierOrder & { id: string; number: string };

const freshOrders = () => {
  invalidateCache("purchaseOrders");
  return getPurchaseOrders();
};

/** Check the quantities, save one order per supplier, then send each on WhatsApp. */
export function OrderReview({
  basket,
  products,
  suppliers,
  knownOrders,
  low,
  shopName,
  onBasket,
  onPlaced,
  onClose,
}: {
  basket: Basket;
  products: Product[];
  suppliers: Supplier[];
  /** Orders that existed when this opened. */
  knownOrders: PurchaseOrder[];
  /** Products worth ordering now, offered when the order is still empty. */
  low: Product[];
  shopName: string;
  onBasket: (update: (basket: Basket) => Basket) => void;
  onPlaced: () => void;
  onClose: () => void;
}) {
  const [placed, setPlaced] = useState<Placed[]>([]);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const known = useRef(new Set(knownOrders.map(idOf)));
  const unsure = useRef(new Set<string>()); // suppliers whose last attempt got no reply
  const busy = useRef(false);

  const { orders, missing } = groupBySupplier(basket, products, suppliers);
  const total = orders.reduce((sum, order) => sum + order.total, 0);

  const place = async (order: SupplierOrder): Promise<PurchaseOrder> => {
    const supplierId = idOf(order.supplier);
    if (unsure.current.has(supplierId)) {
      const saved = findSaved(order, await freshOrders(), known.current);
      if (saved) return saved;
      unsure.current.delete(supplierId);
    }
    try {
      const [saved] = await createPurchaseOrders({
        items: order.lines.map((line) => ({
          product: line.productId,
          quantity: line.qty,
          purchasePrice: line.cost,
          supplier: supplierId,
        })),
      });
      return saved;
    } catch (error) {
      if (noReply(error)) unsure.current.add(supplierId);
      throw error;
    }
  };

  const placeAll = async () => {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setProblem(null);
    try {
      for (const order of orders) {
        const saved = await place(order);
        known.current.add(idOf(saved));
        setPlaced((current) => [
          ...current,
          { ...order, id: idOf(saved), number: saved.purchaseOrderNumber },
        ]);
        onBasket((current) => {
          const rest = { ...current };
          for (const line of order.lines) delete rest[line.productId];
          return rest;
        });
      }
    } catch (error) {
      setProblem(
        noReply(error)
          ? "No reply from the server. Try again. Nothing will be ordered twice."
          : errorText(error, "The order was not saved. Try again."),
      );
    } finally {
      busy.current = false;
      setSaving(false);
      onPlaced();
    }
  };

  const changeQty = (productId: string, qty: number) =>
    onBasket((current) => {
      if (qty > 0) return { ...current, [productId]: { ...current[productId], qty } };
      const { [productId]: _removed, ...rest } = current;
      return rest;
    });

  const add = (added: Product[]) =>
    onBasket((current) => ({
      ...current,
      ...Object.fromEntries(
        added
          .filter((product) => !current[product.id])
          .map((product) => [product.id, { qty: suggestedQty(product) }]),
      ),
    }));

  const finished = orders.length === 0 && missing.length === 0;
  const empty = finished && placed.length === 0;

  return (
    <Popup title={finished && placed.length > 0 ? "Order saved" : "Your order"} onClose={onClose}>
      <div className="space-y-5">
        {placed.map((order) => (
          <motion.section
            key={order.id}
            aria-label={`Order to ${order.supplier.supplierName}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="rounded-xl border border-border p-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold">{order.supplier.supplierName}</h3>
                <p className="text-sm text-muted-foreground">
                  {order.number},{" "}
                  {order.lines.length === 1 ? "1 product" : `${order.lines.length} products`}
                </p>
              </div>
              <span className="font-semibold">{formatCurrency(order.total)}</span>
            </div>
            <div className="mt-3">
              <SendOrder
                id={order.id}
                number={order.number}
                supplier={order.supplier}
                supplierName={order.supplier.supplierName}
                lines={order.lines}
                shopName={shopName}
                onSent={onPlaced}
              />
            </div>
          </motion.section>
        ))}
        {missing.length > 0 && (
          <section aria-label="No supplier yet" className="rounded-xl bg-tint p-4">
            <h3 className="font-semibold text-tint-foreground">Who supplies these?</h3>
            {suppliers.length === 0 ? (
              <p className="mt-1 text-sm">
                You have no suppliers yet.{" "}
                <Link to="/suppliers" className="font-medium underline underline-offset-4">
                  Add one
                </Link>
                , then come back. This order will be kept.
              </p>
            ) : (
              <ul className="mt-2 space-y-3">
                {missing.map((product) => (
                  <li key={product.id}>
                    <label className="text-sm font-medium" htmlFor={`from-${product.id}`}>
                      {product.name}
                    </label>
                    <select
                      id={`from-${product.id}`}
                      value=""
                      onChange={(event) => {
                        const supplierId = event.target.value;
                        onBasket((current) => ({
                          ...current,
                          [product.id]: { ...current[product.id], supplierId },
                        }));
                      }}
                      className="mt-1 h-11 w-full rounded-md border border-input bg-card px-3 text-base md:text-sm"
                    >
                      <option value="">Choose a supplier</option>
                      {suppliers.map((supplier) => (
                        <option key={idOf(supplier)} value={idOf(supplier)}>
                          {supplier.supplierName}
                        </option>
                      ))}
                    </select>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {orders.map((order) => (
          <section key={idOf(order.supplier)} aria-label={order.supplier.supplierName}>
            <h3 className="flex items-baseline justify-between gap-3 font-semibold">
              {order.supplier.supplierName}
              <span className="text-sm">
                <Ticker text={formatCurrency(order.total)} settled />
              </span>
            </h3>
            <ul className="mt-1.5">
              {order.lines.map((line) => (
                <li
                  key={line.productId}
                  className="flex min-h-14 items-center gap-3 border-t border-border py-1.5"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-medium leading-snug">{line.name}</span>
                    <span className="text-sm text-muted-foreground">
                      {formatCurrency(line.cost)} each last time
                    </span>
                  </span>
                  <Stepper
                    name={line.name}
                    qty={line.qty}
                    max={MOST}
                    onChange={(qty) => !saving && changeQty(line.productId, qty)}
                  />
                </li>
              ))}
            </ul>
          </section>
        ))}

        {empty && (
          <p className="text-muted-foreground">
            Add what you need. You get one order for each supplier.
          </p>
        )}
        {empty && low.length > 0 && (
          <Button variant="key" className="h-12 w-full text-base" onClick={() => add(low)}>
            Add {low.length === 1 ? low[0].name : `the ${low.length} that are running low`}
          </Button>
        )}
        {(empty || !finished) && (
          <Button
            variant="outline"
            className="h-11 w-full"
            disabled={saving}
            onClick={() => setPicking(true)}
          >
            <Plus aria-hidden /> Add {empty ? "a product" : "another product"}
          </Button>
        )}

        {problem && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {problem}
          </p>
        )}
        {orders.length > 0 ? (
          <Button
            variant="key"
            className="h-12 w-full text-base font-semibold"
            disabled={saving}
            onClick={() => void placeAll()}
          >
            {saving && <Loader2 className="animate-spin" aria-hidden />}
            {saving
              ? "Saving…"
              : problem
                ? "Try again"
                : `Save ${orders.length === 1 ? "order" : `${orders.length} orders`}, ${formatCurrency(total)}`}
          </Button>
        ) : (
          finished &&
          placed.length > 0 && (
            <Button variant="outline" className="h-11 w-full" onClick={onClose}>
              Done
            </Button>
          )
        )}
      </div>
      {picking && (
        <PickDialog
          open
          title="Which product?"
          options={products
            .filter((product) => !basket[product.id])
            .map((product) => ({
              id: product.id,
              name: product.name,
              detail: `${product.stock} left`,
            }))}
          onPick={(id) => {
            setPicking(false);
            add(products.filter((product) => product.id === id));
          }}
          onClose={() => setPicking(false)}
        />
      )}
    </Popup>
  );
}

import { Link } from "@tanstack/react-router";
import { ChevronRight, MessageCircle, Pencil, Phone } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  deleteSupplier,
  updateSupplier,
  type Product,
  type PurchaseOrder,
  type Supplier,
} from "@/lib/api";
import { formatCurrency } from "@/lib/currency";
import { errorText } from "@/lib/error-text";
import { formatDate } from "@/lib/format-date";
import { normalizePhoneForWhatsApp } from "@/lib/invoice";
import { isOpen, stateOf, usualDays } from "@/lib/orders";
import { formatPhone, localNumber } from "@/lib/phone";
import { idOf, whatsAppOf } from "@/lib/reorder";
import { cn } from "@/lib/utils";

const ORDERS_SHOWN = 5;

/** One supplier: how to reach them, what they bring, and what is on its way. */
export function SupplierDetail({
  supplier,
  orders,
  products,
  low,
  onOrder,
  onEdit,
  onChanged,
  onDeleted,
}: {
  supplier: Supplier;
  /** Their orders, newest first. */
  orders: PurchaseOrder[];
  /** What they usually bring. */
  products: Product[];
  /** Those of their products that need ordering now. */
  low: Product[];
  onOrder: () => void;
  onEdit: () => void;
  onChanged: () => void;
  onDeleted: () => void;
}) {
  const [deleting, setDeleting] = useState<"no" | "asking" | "busy">("no");
  const [problem, setProblem] = useState<string | null>(null);
  const now = new Date();
  const waiting = orders.filter(isOpen).length;
  const arrived = orders.filter((order) => order.status === "Received");
  const days = usualDays(orders);
  const whatsApp = normalizePhoneForWhatsApp(whatsAppOf(supplier));
  const address = [supplier.address, supplier.city, supplier.state, supplier.pincode]
    .filter(Boolean)
    .join(", ");

  const act = async (work: () => Promise<unknown>, failed: string, then: () => void) => {
    setProblem(null);
    try {
      await work();
      then();
    } catch (error) {
      setProblem(errorText(error, failed));
      setDeleting((current) => (current === "busy" ? "asking" : current));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold leading-snug">{supplier.supplierName}</h2>
          <p className="text-sm text-muted-foreground">
            {[supplier.contactPerson, formatPhone(supplier.mobileNumber)]
              .filter(Boolean)
              .join(", ")}
          </p>
          {!supplier.isActive && (
            <p className="mt-1 text-sm text-tint-foreground">You stopped using this supplier.</p>
          )}
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="-mr-2 h-11 w-11 shrink-0"
          aria-label={`Edit ${supplier.supplierName}`}
          onClick={onEdit}
        >
          <Pencil />
        </Button>
      </div>

      {supplier.isActive && (
        <Button
          variant={low.length > 0 ? "key" : "outline"}
          className="h-12 w-full text-base font-semibold"
          onClick={onOrder}
        >
          {low.length === 0
            ? "New order"
            : low.length === 1
              ? `Order ${low[0].name}`
              : `Order ${low.length} products running low`}
        </Button>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" className="h-11" asChild>
          <a href={`tel:+91${localNumber(supplier.mobileNumber)}`}>
            <Phone aria-hidden /> Call
          </a>
        </Button>
        {whatsApp && (
          <Button variant="outline" className="h-11" asChild>
            <a href={`https://wa.me/${whatsApp}`} target="_blank" rel="noopener noreferrer">
              <MessageCircle aria-hidden /> WhatsApp
            </a>
          </Button>
        )}
      </div>

      <dl className="text-sm">
        {[
          ["Bought from them", formatCurrency(arrived.reduce((sum, o) => sum + o.totalAmount, 0))],
          [
            "Usually takes",
            days === null
              ? "Not known yet"
              : days === 1
                ? "1 day"
                : days === 0
                  ? "Same day"
                  : `${days} days`,
          ],
          ["GST number", supplier.gstNumber],
          ["Email", supplier.email],
          ["Address", address],
          ["Notes", supplier.notes],
        ]
          .filter(([, value]) => value)
          .map(([name, value]) => (
            <div
              key={name}
              className="flex min-h-10 items-center justify-between gap-4 border-t border-border py-2"
            >
              <dt className="shrink-0 text-muted-foreground">{name}</dt>
              <dd className="min-w-0 break-words text-right font-medium">{value}</dd>
            </div>
          ))}
      </dl>

      <section aria-label="What they bring">
        <h3 className="text-[15px] font-semibold">What they bring</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {products.length > 0
            ? products.map((product) => product.name).join(", ")
            : "Nothing yet. Set a product’s usual supplier on the Inventory page."}
        </p>
      </section>

      <section aria-label="Orders">
        <h3 className="flex items-baseline justify-between gap-3 text-[15px] font-semibold">
          Orders
          {waiting > 0 && (
            <span className="text-sm font-normal text-muted-foreground">{waiting} open</span>
          )}
        </h3>
        {orders.length === 0 ? (
          <p className="mt-1 text-sm text-muted-foreground">No orders yet.</p>
        ) : (
          <ul className="mt-1.5">
            {orders.slice(0, ORDERS_SHOWN).map((order) => {
              const state = stateOf(order, now);
              return (
                <li key={idOf(order)} className="border-t border-border">
                  <Link
                    to="/purchase-orders"
                    search={{ open: idOf(order) }}
                    className="-mx-2 flex min-h-12 items-center justify-between gap-3 rounded-md px-2 text-sm transition-colors hover:bg-accent"
                  >
                    <span>
                      <span className="block font-medium">{formatDate(order.createdAt)}</span>
                      <span className="text-muted-foreground">{order.purchaseOrderNumber}</span>
                    </span>
                    <span className="flex items-center gap-2 text-right">
                      <span>
                        <span className="block font-medium">
                          {formatCurrency(order.totalAmount)}
                        </span>
                        <span
                          className={cn(
                            state.late ? "text-tint-foreground" : "text-muted-foreground",
                          )}
                        >
                          {state.label}
                        </span>
                      </span>
                      <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="border-t border-border pt-3">
        {deleting === "no" ? (
          <div className="-ml-3 flex flex-wrap">
            <Button
              variant="ghost"
              className="h-11 px-3 font-normal text-muted-foreground"
              onClick={() =>
                void act(
                  () => updateSupplier(idOf(supplier), { isActive: !supplier.isActive }),
                  "Not saved. Try again.",
                  onChanged,
                )
              }
            >
              {supplier.isActive ? "Stop using" : "Use again"}
            </Button>
            <Button
              variant="ghost"
              className="h-11 px-3 font-normal text-muted-foreground"
              onClick={() => setDeleting("asking")}
            >
              Delete
            </Button>
          </div>
        ) : (
          <div role="group" aria-label="Delete this supplier">
            <p className="text-sm">
              Delete {supplier.supplierName}?
              {waiting > 0 &&
                ` ${waiting === 1 ? "An order is" : `${waiting} orders are`} still open.`}
              {products.length > 0 &&
                ` ${products.length === 1 ? "1 product" : `${products.length} products`} will have no usual supplier.`}{" "}
              This cannot be undone.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Button
                variant="outline"
                className="h-11"
                disabled={deleting === "busy"}
                onClick={() => setDeleting("no")}
              >
                Keep them
              </Button>
              <Button
                variant="destructive"
                className="h-11"
                disabled={deleting === "busy"}
                onClick={() => {
                  setDeleting("busy");
                  void act(
                    () => deleteSupplier(idOf(supplier)),
                    "The supplier was not deleted. Try again.",
                    onDeleted,
                  );
                }}
              >
                {deleting === "busy" ? "Deleting…" : "Delete"}
              </Button>
            </div>
          </div>
        )}
        {problem && (
          <p role="alert" className="mt-2 text-sm font-medium text-destructive">
            {problem}
          </p>
        )}
      </div>
    </div>
  );
}

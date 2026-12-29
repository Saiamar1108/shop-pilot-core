import { Link } from "@tanstack/react-router";
import { ChevronRight, Copy, FileText, MessageCircle, Phone } from "lucide-react";
import { useState } from "react";
import { DeliveryForm } from "@/components/orders/DeliveryForm";
import { SendOrder } from "@/components/orders/SendOrder";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  updatePurchaseOrder,
  type BusinessProfile,
  type PurchaseOrder,
  type Supplier,
} from "@/lib/api";
import { formatCurrency } from "@/lib/currency";
import { errorText } from "@/lib/error-text";
import { formatDate } from "@/lib/format-date";
import { openWhatsApp } from "@/lib/invoice";
import { isOpen, stateOf } from "@/lib/orders";
import { localNumber } from "@/lib/phone";
import { downloadPurchaseOrderPDF } from "@/lib/purchaseOrderPdf";
import { idOf, whatsAppOf } from "@/lib/reorder";
import { cn } from "@/lib/utils";

const dayValue = (iso?: string) => {
  if (!iso) return "";
  const date = new Date(iso);
  const two = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
};

/** One order: what was asked for, what has come, and the next thing to do about it. */
export function OrderDetail({
  order,
  supplier,
  business,
  onChanged,
  onAgain,
}: {
  order: PurchaseOrder;
  supplier?: Supplier;
  business: BusinessProfile;
  onChanged: () => void;
  onAgain: () => void;
}) {
  const [receiving, setReceiving] = useState(false);
  const [cancelling, setCancelling] = useState<"no" | "asking" | "busy">("no");
  const [message, setMessage] = useState<string | null>(null);
  const state = stateOf(order, new Date());
  const open = isOpen(order);
  const shopName = business.storeName || "our shop";
  const phone = localNumber(supplier?.mobileNumber ?? "");

  const update = async (change: Partial<PurchaseOrder>, failed: string) => {
    setMessage(null);
    try {
      await updatePurchaseOrder(idOf(order), change);
      onChanged();
      return true;
    } catch (error) {
      setMessage(errorText(error, failed));
      return false;
    }
  };

  const askWhen = () => {
    setMessage(null);
    const lines = order.items
      .filter((item) => item.quantity > (item.receivedQuantity ?? 0))
      .map((item) => `${item.quantity - (item.receivedQuantity ?? 0)} x ${item.productName}`);
    const hello = supplier?.contactPerson
      ? `Hello ${supplier.contactPerson.split(" ")[0]}`
      : "Hello";
    try {
      openWhatsApp(
        whatsAppOf(supplier),
        [
          `${hello}, when will order ${order.purchaseOrderNumber} reach ${shopName}?`,
          "Still to come:",
          "",
          ...lines,
          "",
          "Thank you.",
        ].join("\n"),
      );
      setMessage("WhatsApp is open with your question. Press send there.");
    } catch {
      setMessage(`${order.supplierName} has no mobile number saved. Add it on the Suppliers page.`);
    }
  };

  const makePdf = async () => {
    setMessage(null);
    try {
      await downloadPurchaseOrderPDF({ purchaseOrder: order, business });
    } catch {
      setMessage("The PDF could not be made. Try again.");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link
            to="/suppliers"
            search={{ open: idOf(order.supplier) }}
            className="group inline-flex min-h-8 items-center gap-0.5 text-lg font-semibold leading-snug"
          >
            {order.supplierName}
            <ChevronRight
              className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
              aria-hidden
            />
          </Link>
          <p className="text-sm text-muted-foreground">
            {order.purchaseOrderNumber}, made {formatDate(order.createdAt)}
          </p>
        </div>
        {phone && (
          <Button variant="ghost" size="icon" className="-mr-2 h-11 w-11 shrink-0" asChild>
            <a href={`tel:+91${phone}`} aria-label={`Call ${order.supplierName}`}>
              <Phone />
            </a>
          </Button>
        )}
      </div>

      <div className="flex items-end justify-between gap-3">
        <div>
          <p
            className={cn("text-sm", state.late ? "text-tint-foreground" : "text-muted-foreground")}
          >
            {state.label}
            {state.kind === "done" && order.receivedDate && ` ${formatDate(order.receivedDate)}`}
          </p>
          <p className="figure mt-1 text-3xl">{formatCurrency(order.totalAmount)}</p>
        </div>
        {open && (
          <label className="text-right text-sm text-muted-foreground">
            Expected
            <Input
              type="date"
              value={dayValue(order.expectedDeliveryDate)}
              onChange={(event) => {
                if (!event.target.value) return;
                const [year, month, day] = event.target.value.split("-").map(Number);
                void update(
                  { expectedDeliveryDate: new Date(year, month - 1, day, 12).toISOString() },
                  "The date was not saved. Try again.",
                );
              }}
              className="mt-1 h-11 w-[10.25rem] px-2 text-base text-foreground md:text-sm"
            />
          </label>
        )}
      </div>

      {receiving ? (
        <DeliveryForm order={order} onSaved={onChanged} onClose={() => setReceiving(false)} />
      ) : (
        open && (
          <div className="space-y-2">
            {state.kind === "draft" && (
              <SendOrder
                id={idOf(order)}
                number={order.purchaseOrderNumber}
                supplier={supplier}
                supplierName={order.supplierName}
                lines={order.items.map((item) => ({ name: item.productName, qty: item.quantity }))}
                shopName={shopName}
                onSent={onChanged}
              />
            )}
            <Button
              variant={state.kind === "draft" ? "outline" : "key"}
              className="h-12 w-full text-base font-semibold"
              onClick={() => setReceiving(true)}
            >
              It has arrived
            </Button>
          </div>
        )
      )}

      <div className={cn("grid grid-cols-2 gap-2", receiving && "hidden")}>
        {open && state.kind !== "draft" && (
          <Button variant="outline" className="col-span-2 h-11" onClick={askWhen}>
            <MessageCircle aria-hidden /> Ask when it will come
          </Button>
        )}
        <Button variant="outline" className="h-11" onClick={() => void makePdf()}>
          <FileText aria-hidden /> PDF
        </Button>
        <Button variant="outline" className="h-11" onClick={onAgain}>
          <Copy aria-hidden /> Order again
        </Button>
      </div>
      {message && (
        <p role="status" className="text-sm text-muted-foreground">
          {message}
        </p>
      )}

      <section aria-label="Products">
        <ul className="text-sm">
          {order.items.map((item) => (
            <li
              key={idOf(item.product)}
              className="flex min-h-11 items-center justify-between gap-3 border-t border-border py-1.5"
            >
              <span className="min-w-0">
                <span className="block font-medium leading-snug">{item.productName}</span>
                <span className="text-muted-foreground">
                  {item.quantity} × {formatCurrency(item.purchasePrice)}
                  {(item.receivedQuantity ?? 0) > 0 &&
                    item.receivedQuantity < item.quantity &&
                    `, ${item.receivedQuantity} arrived`}
                </span>
              </span>
              <span className="shrink-0 font-medium">
                {formatCurrency(item.quantity * item.purchasePrice)}
              </span>
            </li>
          ))}
        </ul>
        {(order.notes || order.invoiceNumber) && (
          <p className="border-t border-border pt-3 text-sm text-muted-foreground">
            {[order.invoiceNumber && `Their bill ${order.invoiceNumber}`, order.notes]
              .filter(Boolean)
              .join(". ")}
          </p>
        )}
      </section>

      {open && !receiving && (
        <div className="border-t border-border pt-3">
          {cancelling === "no" ? (
            <Button
              variant="ghost"
              className="-ml-3 h-11 px-3 font-normal text-muted-foreground"
              onClick={() => setCancelling("asking")}
            >
              Cancel this order
            </Button>
          ) : (
            <div role="group" aria-label="Cancel this order">
              <p className="text-sm">
                Cancel {order.purchaseOrderNumber}?
                {state.kind !== "draft" && ` Tell ${order.supplierName} yourself.`} This cannot be
                undone.
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  className="h-11"
                  disabled={cancelling === "busy"}
                  onClick={() => setCancelling("no")}
                >
                  Keep it
                </Button>
                <Button
                  variant="destructive"
                  className="h-11"
                  disabled={cancelling === "busy"}
                  onClick={() => {
                    setCancelling("busy");
                    void update({ status: "Cancelled" }, "Not cancelled yet. Try again.").then(
                      (done) => setCancelling(done ? "no" : "asking"),
                    );
                  }}
                >
                  {cancelling === "busy" ? "Cancelling…" : "Cancel order"}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

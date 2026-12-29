import { motion } from "framer-motion";
import { ChevronDown, Loader2 } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { SuccessTick } from "@/components/kit/SuccessTick";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getPurchaseOrders, receiveGoods, type PurchaseOrder } from "@/lib/api";
import { invalidateCache } from "@/lib/apiCache";
import { errorText, noReply } from "@/lib/error-text";
import { thud } from "@/lib/feel";
import { emitDataRefresh } from "@/lib/live-refresh";
import { deliveryItems, wasDelivered, type Arrival } from "@/lib/orders";
import { idOf } from "@/lib/reorder";

/** What came off the van: everything by default, changed only where it differs. */
export function DeliveryForm({
  order,
  onSaved,
  onClose,
}: {
  order: PurchaseOrder;
  onSaved: () => void;
  onClose: () => void;
}) {
  // The order as it was when the goods arrived, which a retry is compared with.
  const [before] = useState(order);
  const waiting = before.items.filter((item) => item.quantity > (item.receivedQuantity ?? 0));
  const [arrivals, setArrivals] = useState<Record<string, Arrival>>(() =>
    Object.fromEntries(
      waiting.map((item) => [
        idOf(item.product),
        {
          qty: item.quantity - (item.receivedQuantity ?? 0),
          price: String(item.purchasePrice),
        },
      ]),
    ),
  );
  const [billNumber, setBillNumber] = useState("");
  const [step, setStep] = useState<"open" | "saving" | "unsure" | "done">("open");
  const [problem, setProblem] = useState<string | null>(null);
  const [added, setAdded] = useState(0);
  const busy = useRef(false);
  const locked = step !== "open";

  const change = (product: string, update: Partial<Arrival>) => {
    setProblem(null);
    setArrivals((current) => ({ ...current, [product]: { ...current[product], ...update } }));
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (busy.current) return;
    for (const item of waiting) {
      const { qty, price } = arrivals[idOf(item.product)];
      const left = item.quantity - (item.receivedQuantity ?? 0);
      if (!Number.isInteger(qty) || qty < 0 || qty > left) {
        setProblem(`${item.productName}: enter a whole number from 0 to ${left}.`);
        return;
      }
      if (qty > 0 && !(Number(price) > 0)) {
        setProblem(`${item.productName}: enter what you paid for one.`);
        return;
      }
    }
    const sent = deliveryItems(before, arrivals);
    if (sent.length === 0) {
      setProblem("Enter how many arrived of at least one product.");
      return;
    }

    busy.current = true;
    const retrying = step === "unsure";
    setStep("saving");
    setProblem(null);
    try {
      let saved = false;
      if (retrying) {
        invalidateCache("purchaseOrders");
        const latest = (await getPurchaseOrders()).find((item) => idOf(item) === idOf(before));
        saved = Boolean(latest && wasDelivered(before, sent, latest));
      }
      if (!saved) {
        await receiveGoods(idOf(before), {
          receivedItems: sent,
          invoiceNumber: billNumber.trim() || undefined,
        });
      }
      setAdded(sent.reduce((sum, item) => sum + item.receivedQuantity, 0));
      setStep("done");
      thud();
      emitDataRefresh();
      onSaved();
    } catch (error) {
      const lost = noReply(error);
      setStep(lost ? "unsure" : "open");
      setProblem(
        lost
          ? "No reply from the server. Try again. Nothing will be added twice."
          : errorText(error, "The delivery was not saved. Try again."),
      );
    } finally {
      busy.current = false;
    }
  };

  if (step === "done") {
    return (
      <div role="status" className="flex flex-col items-center py-2 text-center">
        <SuccessTick />
        <p className="mt-3 font-semibold">{added} added to stock</p>
        <Button variant="outline" className="mt-4 h-11 w-full" onClick={onClose}>
          Done
        </Button>
      </div>
    );
  }

  return (
    <motion.form
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      onSubmit={save}
      noValidate
      className="space-y-4"
    >
      <h3 className="text-[15px] font-semibold">What arrived?</h3>
      <ul className="space-y-4">
        {waiting.map((item) => {
          const product = idOf(item.product);
          const arrival = arrivals[product];
          const left = item.quantity - (item.receivedQuantity ?? 0);
          return (
            <li key={product}>
              <p className="text-sm font-medium">{item.productName}</p>
              <div className="mt-1.5 grid grid-cols-2 gap-3">
                <label className="text-sm text-muted-foreground">
                  Arrived, of {left}
                  <Input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={left}
                    readOnly={locked}
                    aria-label={`How many ${item.productName} arrived, of ${left}`}
                    value={Number.isNaN(arrival.qty) ? "" : arrival.qty}
                    onFocus={(event) => event.target.select()}
                    onChange={(event) => change(product, { qty: event.target.valueAsNumber })}
                    className="mt-1 h-11 text-base font-semibold text-foreground md:text-base"
                  />
                </label>
                <label className="text-sm text-muted-foreground">
                  Paid for one (₹)
                  <Input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="0.01"
                    readOnly={locked}
                    aria-label={`Paid for one ${item.productName}`}
                    value={arrival.price}
                    onFocus={(event) => event.target.select()}
                    onChange={(event) => change(product, { price: event.target.value })}
                    className="mt-1 h-11 text-base text-foreground md:text-base"
                  />
                </label>
              </div>
            </li>
          );
        })}
      </ul>

      <details className="group">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 text-sm font-medium [&::-webkit-details-marker]:hidden">
          Their bill number, batches and expiry
          <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="space-y-4 pt-2">
          <label className="block text-sm text-muted-foreground">
            Their bill number
            <Input
              value={billNumber}
              readOnly={locked}
              onChange={(event) => setBillNumber(event.target.value)}
              className="mt-1 h-11 text-base text-foreground md:text-sm"
            />
          </label>
          {waiting.map((item) => {
            const product = idOf(item.product);
            return (
              <div key={product}>
                <p className="text-sm font-medium">{item.productName}</p>
                <div className="mt-1.5 grid grid-cols-2 gap-3">
                  <label className="text-sm text-muted-foreground">
                    Batch
                    <Input
                      readOnly={locked}
                      aria-label={`Batch of ${item.productName}`}
                      value={arrivals[product].batch ?? ""}
                      onChange={(event) => change(product, { batch: event.target.value })}
                      className="mt-1 h-11 text-base text-foreground md:text-sm"
                    />
                  </label>
                  <label className="text-sm text-muted-foreground">
                    Expiry
                    <Input
                      type="date"
                      readOnly={locked}
                      aria-label={`Expiry of ${item.productName}`}
                      value={arrivals[product].expiry ?? ""}
                      onChange={(event) => change(product, { expiry: event.target.value })}
                      className="mt-1 h-11 px-2 text-base text-foreground md:text-sm"
                    />
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      </details>

      {problem && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {problem}
        </p>
      )}
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2">
        <Button
          type="button"
          variant="ghost"
          className="h-12 px-4"
          disabled={step === "saving"}
          onClick={() => {
            if (step === "unsure") onSaved();
            onClose();
          }}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          variant="key"
          className="h-12 text-base font-semibold"
          disabled={step === "saving"}
        >
          {step === "saving" && <Loader2 className="animate-spin" aria-hidden />}
          {step === "saving" ? "Saving…" : step === "unsure" ? "Try again" : "Add to stock"}
        </Button>
      </div>
    </motion.form>
  );
}

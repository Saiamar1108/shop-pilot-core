import { motion } from "framer-motion";
import { Loader2 } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { Segmented } from "@/components/kit/Segmented";
import { SuccessTick } from "@/components/kit/SuccessTick";
import { Button } from "@/components/ui/button";
import { updateInvoicePayment, type Invoice } from "@/lib/api";
import { formatCurrency } from "@/lib/currency";
import { amountProblem, spreadPayment, type PaymentStep } from "@/lib/dues";
import { errorText, noReply } from "@/lib/error-text";
import { thud } from "@/lib/feel";
import { emitDataRefresh } from "@/lib/live-refresh";
import { notePayment } from "@/lib/shop-changes";

const METHODS = [
  { value: "Cash", label: "Cash" },
  { value: "UPI", label: "UPI" },
] as const;

const appear = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.18, ease: "easeOut" },
} as const;

/** Money handed over for old bills. Settles the oldest first, whole or in part. */
export function ReceivePayment({
  invoices,
  owed,
  onSaved,
}: {
  /** This customer's bills. */
  invoices: Invoice[];
  owed: number;
  onSaved: () => void;
}) {
  const [step, setStep] = useState<"closed" | "open" | "saving" | "stuck" | "done">("closed");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"Cash" | "UPI">("Cash");
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState(0);
  // Steps still to send. A retry repeats exactly these, so nothing is counted twice.
  const waiting = useRef<PaymentStep[]>([]);
  const busy = useRef(false);

  const send = async () => {
    if (busy.current) return;
    busy.current = true;
    setStep("saving");
    setProblem(null);
    let total = saved;
    try {
      while (waiting.current.length > 0) {
        const [next] = waiting.current;
        await updateInvoicePayment(next.recordId, { ...next.body, paymentMethod: method });
        notePayment(next.invoiceId, next.received);
        waiting.current = waiting.current.slice(1);
        total = Number((total + next.received).toFixed(2));
        setSaved(total);
      }
      setStep("done");
      thud();
    } catch (error) {
      setStep("stuck");
      const part = total > 0 ? `${formatCurrency(total)} was saved. ` : "";
      setProblem(
        part +
          (noReply(error)
            ? "No reply from the server for the rest. Try again. It will not be counted twice."
            : errorText(error, "The rest was not saved. Try again.")),
      );
    } finally {
      busy.current = false;
      emitDataRefresh();
      onSaved();
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const wrong = amountProblem(amount, owed);
    setProblem(wrong);
    if (wrong) return;
    waiting.current = spreadPayment(invoices, Number(amount));
    void send();
  };

  if (step === "done") {
    return (
      <div role="status" className="flex flex-col items-center py-2 text-center">
        <SuccessTick />
        <p className="mt-3 font-semibold">{formatCurrency(saved)} received</p>
        <p className="text-sm text-muted-foreground">
          {owed > 0 ? `${formatCurrency(owed)} still to pay` : "Everything is paid"}
        </p>
        <Button
          variant="outline"
          className="mt-4 h-11 w-full"
          onClick={() => {
            setStep("closed");
            setSaved(0);
          }}
        >
          Done
        </Button>
      </div>
    );
  }

  if (step === "closed") {
    if (owed <= 0) return null;
    return (
      <Button
        variant="key"
        className="h-12 w-full text-base font-semibold"
        onClick={() => {
          setAmount(String(Number(owed.toFixed(2))));
          setProblem(null);
          setStep("open");
        }}
      >
        Record a payment
      </Button>
    );
  }

  const locked = step !== "open";
  return (
    <motion.form {...appear} onSubmit={submit} className="space-y-3">
      <div>
        <label htmlFor="received" className="text-sm font-medium">
          Amount received
        </label>
        <div className="relative mt-1.5">
          <span aria-hidden className="absolute left-3.5 top-1/2 -translate-y-1/2 text-lg">
            ₹
          </span>
          <input
            id="received"
            autoFocus
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0"
            value={amount}
            readOnly={locked}
            aria-invalid={Boolean(problem) && !locked}
            aria-describedby="received-help"
            onFocus={(event) => event.target.select()}
            onChange={(event) => {
              setAmount(event.target.value);
              setProblem(null);
            }}
            className="h-12 w-full rounded-lg border border-input bg-card pl-8 pr-3 text-lg font-semibold focus-visible:border-foreground focus-visible:outline-1 focus-visible:outline-offset-0"
          />
        </div>
        <p
          id="received-help"
          role={problem ? "alert" : undefined}
          className={
            problem
              ? "mt-1.5 text-sm font-medium text-destructive"
              : "mt-1.5 text-sm text-muted-foreground"
          }
        >
          {problem ?? "Change it if they paid only part. The oldest bill is settled first."}
        </p>
      </div>
      <Segmented
        label="How they paid"
        options={METHODS}
        value={method}
        onChange={(next) => !locked && setMethod(next)}
      />
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2">
        <Button
          type="button"
          variant="ghost"
          className="h-12 px-4"
          disabled={step === "saving" || step === "stuck"}
          onClick={() => setStep("closed")}
        >
          Cancel
        </Button>
        {step === "stuck" ? (
          <Button
            type="button"
            variant="key"
            className="h-12 text-base font-semibold"
            onClick={() => void send()}
          >
            Try again
          </Button>
        ) : (
          <Button
            type="submit"
            variant="key"
            className="h-12 text-base font-semibold"
            disabled={step === "saving"}
          >
            {step === "saving" && <Loader2 className="animate-spin" aria-hidden />}
            {step === "saving" ? "Saving…" : "Save payment"}
          </Button>
        )}
      </div>
    </motion.form>
  );
}

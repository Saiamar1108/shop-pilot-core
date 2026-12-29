import { Check, MessageCircle } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { markPurchaseOrderSent, type Supplier } from "@/lib/api";
import { errorText } from "@/lib/error-text";
import { openWhatsApp } from "@/lib/invoice";
import { orderMessage, whatsAppOf } from "@/lib/reorder";

/** Opens WhatsApp with the order, then asks, because only the owner knows it was sent. */
export function SendOrder({
  id,
  number,
  supplier,
  supplierName,
  lines,
  shopName,
  onSent,
}: {
  id: string;
  number: string;
  supplier?: Supplier;
  supplierName: string;
  lines: Array<{ name: string; qty: number }>;
  shopName: string;
  onSent: () => void;
}) {
  const [step, setStep] = useState<"saved" | "opened" | "saving" | "sent">("saved");
  const [problem, setProblem] = useState<string | null>(null);

  const send = () => {
    setProblem(null);
    try {
      openWhatsApp(
        whatsAppOf(supplier),
        orderMessage({ number, contact: supplier?.contactPerson, lines }, shopName),
      );
      setStep("opened");
    } catch {
      setProblem(`${supplierName} has no mobile number saved. Add it on the Suppliers page.`);
    }
  };

  const confirm = async () => {
    setProblem(null);
    setStep("saving");
    try {
      await markPurchaseOrderSent(id, { channel: "whatsapp" });
      setStep("sent");
      onSent();
    } catch (error) {
      setProblem(errorText(error, "Not marked as sent yet. Try again."));
      setStep("opened");
    }
  };

  return (
    <div role="status">
      {step === "saved" && (
        <Button variant="key" className="h-12 w-full text-base font-semibold" onClick={send}>
          <MessageCircle aria-hidden /> Send on WhatsApp
        </Button>
      )}
      {(step === "opened" || step === "saving") && (
        <>
          <p className="text-sm">Did you press send in WhatsApp?</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Button variant="outline" className="h-11" onClick={send}>
              Open it again
            </Button>
            <Button className="h-11" disabled={step === "saving"} onClick={() => void confirm()}>
              {step === "saving" ? "Saving…" : "Yes, sent"}
            </Button>
          </div>
        </>
      )}
      {step === "sent" && (
        <p className="flex items-center gap-1.5 text-sm font-medium">
          <Check className="h-4 w-4" aria-hidden /> Sent
        </p>
      )}
      {problem && <p className="mt-2 text-sm font-medium text-destructive">{problem}</p>}
    </div>
  );
}

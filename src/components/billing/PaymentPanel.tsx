import { motion } from "framer-motion";
import { Download, MessageCircle } from "lucide-react";
import { PaymentQr } from "@/components/billing/PaymentQr";
import { Segmented } from "@/components/kit/Segmented";
import { SuccessTick } from "@/components/kit/SuccessTick";
import { Button } from "@/components/ui/button";
import type { Invoice } from "@/lib/api";
import type { BillLine } from "@/lib/bill";
import { formatCurrency } from "@/lib/currency";

const METHODS = [
  { value: "UPI", label: "UPI" },
  { value: "Cash", label: "Cash" },
] as const;

/** A saved bill: take the money, then say clearly that it arrived. */
export function PaymentPanel({
  invoice,
  lines,
  paid,
  method,
  onMethod,
  link,
  onWhatsApp,
  onPdf,
}: {
  invoice: Invoice;
  lines: BillLine[];
  paid: boolean;
  method: "UPI" | "Cash";
  onMethod: (method: "UPI" | "Cash") => void;
  link: string;
  /** Left out where there is nowhere to send a bill, such as the landing page. */
  onWhatsApp?: () => void;
  onPdf?: () => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, x: 28 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
      className="py-5"
    >
      <div className="flex flex-col items-center text-center">
        {paid && <SuccessTick />}
        <p className={paid ? "mt-3 text-muted-foreground" : "text-muted-foreground"}>
          {paid
            ? `Received from ${invoice.customer} by ${invoice.paymentMethod || method}`
            : `${invoice.customer} pays`}
        </p>
        <p className="figure mt-1 text-4xl">
          {formatCurrency(paid ? invoice.total : invoice.pendingAmount)}
        </p>
      </div>

      {!paid && (
        <>
          <Segmented
            label="How they are paying"
            options={METHODS}
            value={method}
            onChange={onMethod}
            className="mt-5"
          />
          <div className="mt-4 grid min-h-52 place-items-center text-center text-muted-foreground">
            {method === "Cash" ? (
              <p>Take the cash, then mark the bill as paid.</p>
            ) : link ? (
              <div>
                <PaymentQr link={link} className="mx-auto h-44 w-44 rounded-lg" />
                <p className="mt-2 text-sm">Scan with any UPI app</p>
              </div>
            ) : (
              <p>Add your UPI ID in Settings, under Shop, to show a QR code here.</p>
            )}
          </div>
        </>
      )}

      {onWhatsApp && onPdf && (
        <div className="mt-5 grid grid-cols-2 gap-2">
          <Button variant="outline" className="h-11" onClick={onWhatsApp}>
            <MessageCircle aria-hidden /> WhatsApp
          </Button>
          <Button variant="outline" className="h-11" onClick={onPdf}>
            <Download aria-hidden /> Save PDF
          </Button>
        </div>
      )}

      <section className="mt-6" aria-label="What was billed">
        <h3 className="flex justify-between text-[15px] font-semibold">
          Bill <span className="font-normal text-muted-foreground">{invoice.id}</span>
        </h3>
        <ul className="mt-1 text-sm">
          {lines.map((line) => (
            <li key={line.productId} className="flex justify-between gap-3 py-1.5">
              <span className="min-w-0">
                {line.qty} × {line.name}
              </span>
              <span className="shrink-0">{formatCurrency(line.qty * line.price)}</span>
            </li>
          ))}
        </ul>
      </section>
    </motion.div>
  );
}

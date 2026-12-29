import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { ChevronRight, Copy, FileText, MessageCircle, QrCode } from "lucide-react";
import { useState } from "react";
import { PaymentQr } from "@/components/billing/PaymentQr";
import { ReceivePayment } from "@/components/customers/ReceivePayment";
import { RemindButton } from "@/components/kit/RemindButton";
import { Ticker } from "@/components/kit/Ticker";
import { Button } from "@/components/ui/button";
import type { BusinessProfile, Customer, Invoice } from "@/lib/api";
import { formatCurrency } from "@/lib/currency";
import { paymentsFor } from "@/lib/day-book";
import { formatDate, formatTime } from "@/lib/format-date";
import {
  calculateInvoiceProfit,
  generateInvoiceWhatsAppMessage,
  getInvoiceOutstanding,
  openWhatsApp,
  paymentLinkFor,
  shareInvoicePDF,
} from "@/lib/invoice";
import { cn } from "@/lib/utils";

/** One bill, as it was made, and what can still be done with it. */
export function InvoiceDetail({
  invoice,
  business,
  customer,
  repeats,
  reminded,
  notice,
  onRemind,
  onPaid,
}: {
  invoice: Invoice;
  business: BusinessProfile;
  customer?: Customer;
  /** The bill this one seems to repeat by mistake. */
  repeats?: string;
  reminded: boolean;
  notice: string | null;
  onRemind: () => void;
  onPaid: () => void;
}) {
  const [showQr, setShowQr] = useState(false);
  const [making, setMaking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const due = getInvoiceOutstanding(invoice);
  const profit = calculateInvoiceProfit(invoice);
  const payments = paymentsFor(invoice);
  const paymentLink = due > 0 ? paymentLinkFor(invoice, business) : "";

  const send = () => {
    setMessage(null);
    try {
      openWhatsApp(
        customer?.phone ?? "",
        generateInvoiceWhatsAppMessage({ invoice, business, customer }),
      );
      setMessage("WhatsApp is open with this bill. Press send there.");
    } catch {
      setMessage(`${invoice.customer} has no mobile number saved. Add it on the Customers page.`);
    }
  };

  const makePdf = async () => {
    setMessage(null);
    setMaking(true);
    try {
      await shareInvoicePDF({ invoice, business, customerName: invoice.customer });
    } catch (error) {
      // Closing the phone's share sheet is a choice, not a failure.
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        setMessage("The PDF could not be made. Try again.");
      }
    } finally {
      setMaking(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <Link
          to="/customers"
          search={{ open: invoice.customerId }}
          className="group inline-flex min-h-8 items-center gap-0.5 text-lg font-semibold leading-snug"
        >
          {invoice.customer}
          <ChevronRight
            className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5"
            aria-hidden
          />
        </Link>
        <p className="text-sm text-muted-foreground">
          {invoice.id}, {formatDate(invoice.createdAt)} at {formatTime(invoice.createdAt)}
        </p>
        {repeats && (
          <p className="mt-2 rounded-lg bg-tint px-3 py-2 text-sm text-tint-foreground">
            This looks the same as {repeats}, made just before it.
          </p>
        )}
      </div>

      <div>
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-sm text-muted-foreground">{due > 0 ? "Still to pay" : "Paid"}</p>
            <p className="figure mt-1 text-3xl">
              <Ticker text={formatCurrency(due > 0 ? due : invoice.amount)} settled />
            </p>
          </div>
          {due > 0 && <RemindButton name={invoice.customer} done={reminded} onClick={onRemind} />}
        </div>
        <p
          role="status"
          className={cn("text-sm text-muted-foreground", (message || notice) && "mt-2")}
        >
          {message ?? notice}
        </p>
      </div>

      <ReceivePayment invoices={[invoice]} owed={due} onSaved={onPaid} />

      <div className="grid grid-cols-2 gap-2">
        {due > 0 && (
          <Button
            variant="outline"
            className="h-11"
            aria-expanded={showQr}
            onClick={() => setShowQr((current) => !current)}
          >
            <QrCode aria-hidden /> {showQr ? "Hide QR" : "Show QR"}
          </Button>
        )}
        <Button variant="outline" className="h-11" onClick={send}>
          <MessageCircle aria-hidden /> WhatsApp
        </Button>
        <Button variant="outline" className="h-11" disabled={making} onClick={() => void makePdf()}>
          <FileText aria-hidden /> {making ? "Making…" : "PDF"}
        </Button>
        <Button variant="outline" className={cn("h-11", due <= 0 && "col-span-2")} asChild>
          <Link to="/billing" search={{ repeatInvoice: invoice.id }}>
            <Copy aria-hidden /> Bill again
          </Link>
        </Button>
      </div>

      {showQr && due > 0 && (
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
          className="text-center text-sm text-muted-foreground"
        >
          {paymentLink ? (
            <>
              <PaymentQr link={paymentLink} className="mx-auto h-48 w-48 rounded-lg" />
              <p className="mt-2">
                Scan with any UPI app to pay {formatCurrency(due)}. Then record the payment here.
              </p>
            </>
          ) : (
            <p>Add your UPI ID in Settings, under Business, to show a QR code here.</p>
          )}
        </motion.div>
      )}

      <section aria-label="Products">
        <ul className="text-sm">
          {invoice.lineItems.map((item, index) => (
            <li
              key={`${item.productId}-${index}`}
              className="flex min-h-11 items-center justify-between gap-3 border-t border-border py-1.5"
            >
              <span className="min-w-0">
                <span className="block font-medium leading-snug">{item.productName}</span>
                <span className="text-muted-foreground">
                  {item.quantity} × {formatCurrency(item.unitPrice)}
                </span>
              </span>
              <span className="shrink-0 font-medium">{formatCurrency(item.lineTotal)}</span>
            </li>
          ))}
        </ul>
        <dl className="border-t border-foreground pt-2 text-sm">
          {invoice.tax > 0 && (
            <div className="flex justify-between gap-3 py-1 text-muted-foreground">
              <dt>Tax</dt>
              <dd>{formatCurrency(invoice.tax)}</dd>
            </div>
          )}
          <div className="flex justify-between gap-3 py-1 text-[15px] font-semibold">
            <dt>Total</dt>
            <dd>{formatCurrency(invoice.amount)}</dd>
          </div>
          {profit !== null && (
            <div className="flex justify-between gap-3 py-1 text-muted-foreground">
              <dt>{profit >= 0 ? "You make" : "You lose"}</dt>
              <dd>{formatCurrency(Math.abs(profit))}</dd>
            </div>
          )}
        </dl>
      </section>

      {payments.length > 0 && (
        <section aria-label="Payments">
          <h3 className="text-[15px] font-semibold">Payments</h3>
          <ul className="mt-1.5 text-sm">
            {payments.map((payment, index) => (
              <li
                key={index}
                className="flex min-h-11 items-center justify-between gap-3 border-t border-border"
              >
                <span>
                  {formatDate(payment.at)}
                  <span className="text-muted-foreground">
                    {invoice.paymentHistory?.[index]?.method &&
                      `, ${invoice.paymentHistory[index].method}`}
                  </span>
                </span>
                <span className="font-medium">{formatCurrency(payment.amount)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

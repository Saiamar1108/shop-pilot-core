import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Download, FileText, MessageCircle, Send } from "lucide-react";
import { toast } from "sonner";
import type { BusinessProfile, Customer, Invoice } from "@/lib/api";
import {
  downloadInvoicePDF,
  generateInvoiceWhatsAppMessage,
  generatePaymentQRCode,
  generateReminderMessage,
  getInvoiceOutstanding,
  openWhatsApp,
  shareInvoicePDF,
} from "@/lib/invoice";

type InvoiceActionsProps = {
  invoice: Invoice;
  business: BusinessProfile;
  customer?: Pick<Customer, "name" | "phone" | "email"> | null;
  compact?: boolean;
  onSent?: () => void;
};

export function InvoiceActions({
  invoice,
  business,
  customer,
  compact = false,
  onSent,
}: InvoiceActionsProps) {
  const [loadingAction, setLoadingAction] = useState<string | null>(null);

  const customerContext = {
    name: customer?.name || invoice.customer,
    phone: customer?.phone || invoice.customerPhone,
    email: customer?.email || invoice.customerEmail,
  };

  const phone = customerContext.phone;
  const outstanding = getInvoiceOutstanding(invoice);
  const isUnpaid = invoice.status !== "paid" && outstanding > 0;

  const runAction = async (key: string, action: () => Promise<void> | void) => {
    try {
      setLoadingAction(key);
      await action();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Action failed");
    } finally {
      setLoadingAction(null);
    }
  };

  const handleSendInvoice = () =>
    runAction("send", () => {
      if (!phone) throw new Error("Customer phone number is required.");
      const message = generateInvoiceWhatsAppMessage({
        invoice,
        business,
        customer: customerContext,
      });
      openWhatsApp(phone, message);
      toast.success("Opening WhatsApp with invoice details");
      onSent?.();
    });

  const handleSendReminder = () =>
    runAction("reminder", () => {
      if (!phone) throw new Error("Customer phone number is required.");
      const message = generateReminderMessage({
        invoice,
        business,
        customer: customerContext,
      });
      openWhatsApp(phone, message);
      toast.success("Payment reminder sent via WhatsApp");
      onSent?.();
    });

  const handleDownloadPdf = () =>
    runAction("download", async () => {
      await downloadInvoicePDF({
        invoice,
        business,
        customerName: customerContext.name,
      });
      toast.success("Invoice PDF downloaded");
    });

  const handleSharePdf = () =>
    runAction("share", async () => {
      await shareInvoicePDF({
        invoice,
        business,
        customerName: customerContext.name,
      });
      toast.success("Invoice PDF shared");
    });

  const handleWhatsAppWithPdf = () =>
    runAction("whatsapp-pdf", async () => {
      if (!phone) throw new Error("Customer phone number is required.");
      await downloadInvoicePDF({
        invoice,
        business,
        customerName: customerContext.name,
      });
      const message = generateInvoiceWhatsAppMessage({
        invoice,
        business,
        customer: customerContext,
      });
      openWhatsApp(phone, `${message}\n\n(PDF downloaded — please attach it before sending.)`);
      toast.success("PDF downloaded. Attach it in WhatsApp before sending.");
    });

  const qr = generatePaymentQRCode({
    business,
    amount: invoice.total || invoice.amount,
    note: `Payment for invoice ${invoice.invoiceNumber || invoice.id}`,
    transactionRef: invoice.invoiceNumber || invoice.id,
    size: 240,
  });

  const buttonSize = compact ? "sm" : "sm";
  const buttonClass = compact ? "h-8 text-xs" : "";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size={buttonSize}
          variant="outline"
          className={buttonClass}
          disabled={!!loadingAction || !phone}
          onClick={() => void handleSendInvoice()}
        >
          <Send className="h-3.5 w-3.5 mr-1" />
          {loadingAction === "send" ? "Sending…" : "Send on WhatsApp"}
        </Button>

        {isUnpaid && (
          <Button
            type="button"
            size={buttonSize}
            variant="outline"
            className={buttonClass}
            disabled={!!loadingAction || !phone}
            onClick={() => void handleSendReminder()}
          >
            <MessageCircle className="h-3.5 w-3.5 mr-1" />
            {loadingAction === "reminder" ? "Sending…" : "Send reminder"}
          </Button>
        )}

        <Button
          type="button"
          size={buttonSize}
          variant="outline"
          className={buttonClass}
          disabled={!!loadingAction}
          onClick={() => void handleDownloadPdf()}
        >
          <Download className="h-3.5 w-3.5 mr-1" />
          {loadingAction === "download" ? "Preparing…" : "Download PDF"}
        </Button>

        <Button
          type="button"
          size={buttonSize}
          variant="outline"
          className={buttonClass}
          disabled={!!loadingAction}
          onClick={() => void handleSharePdf()}
        >
          <FileText className="h-3.5 w-3.5 mr-1" />
          {loadingAction === "share" ? "Sharing…" : "Share PDF"}
        </Button>

        <Button
          type="button"
          size={buttonSize}
          className={buttonClass}
          disabled={!!loadingAction || !phone}
          onClick={() => void handleWhatsAppWithPdf()}
        >
          <MessageCircle className="h-3.5 w-3.5 mr-1" />
          WhatsApp + PDF
        </Button>
      </div>

      {isUnpaid && (
        <div className="rounded-lg border p-4 bg-muted/30 text-center">
          {qr.qrImageUrl ? (
            <div className="space-y-3">
              <p className="font-semibold text-foreground">Scan to pay</p>
              <img
                src={qr.qrImageUrl}
                alt="UPI payment QR code"
                className="mx-auto h-48 w-48 rounded-md border bg-white p-2"
              />
              <p className="text-xs text-muted-foreground">UPI ID: {business.upiId}</p>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Add your UPI ID in Settings, under Business, to show a payment QR code here.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

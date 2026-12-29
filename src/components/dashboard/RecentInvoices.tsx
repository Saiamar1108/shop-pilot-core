import { Link } from "@tanstack/react-router";
import { PaymentStatusBadge } from "@/components/billing/PaymentStatusBadge";
import type { Invoice } from "@/lib/api";
import { formatCurrency } from "@/lib/currency";
import { formatDate } from "@/lib/format-date";

export function RecentInvoices({ invoices }: { invoices: Invoice[] }) {
  return (
    <div>
      <ul className="divide-y divide-border">
        {invoices.map((invoice) => (
          <li key={invoice.id} className="flex items-center gap-3 py-2.5">
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">{invoice.customer}</div>
              <div className="truncate text-sm text-muted-foreground">
                {invoice.id}, {formatDate(invoice.createdAt)}
              </div>
            </div>
            <PaymentStatusBadge status={invoice.status} />
            <div className="w-20 shrink-0 text-right font-medium">
              {formatCurrency(invoice.amount)}
            </div>
          </li>
        ))}
      </ul>
      <Link
        to="/invoices"
        className="mt-3 inline-block font-medium text-primary underline-offset-4 hover:underline"
      >
        See all invoices
      </Link>
    </div>
  );
}

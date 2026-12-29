import { Link } from "@tanstack/react-router";
import { Pencil, Phone, Receipt } from "lucide-react";
import { ReceivePayment } from "@/components/customers/ReceivePayment";
import { RemindButton } from "@/components/kit/RemindButton";
import { Ticker } from "@/components/kit/Ticker";
import { Button } from "@/components/ui/button";
import type { Customer, Invoice, Product } from "@/lib/api";
import { usualItems } from "@/lib/bill";
import { formatCurrency } from "@/lib/currency";
import { unpaidBills } from "@/lib/dues";
import { formatDate } from "@/lib/format-date";
import { getInvoiceOutstanding } from "@/lib/invoice";
import { formatPhone, localNumber } from "@/lib/phone";

const BILLS_SHOWN = 6;

/** Everything about one customer: what they owe, how to reach them, what they buy. */
export function CustomerDetail({
  customer,
  invoices,
  products,
  owed,
  reminded,
  notice,
  onRemind,
  onEdit,
  onPaid,
}: {
  customer: Customer;
  /** This customer's bills, newest first. */
  invoices: Invoice[];
  products: Product[];
  owed: number;
  reminded: boolean;
  notice: string | null;
  onRemind: () => void;
  onEdit: () => void;
  onPaid: () => void;
}) {
  const unpaid = unpaidBills(invoices);
  const bills = [...unpaid, ...invoices.filter((invoice) => !unpaid.includes(invoice))];
  const usual = usualItems(customer.id, invoices, products);
  const billed = invoices.reduce((sum, invoice) => sum + invoice.amount, 0);

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold leading-snug">{customer.name}</h2>
          <p className="text-sm text-muted-foreground">
            {customer.phone ? formatPhone(customer.phone) : "No mobile number saved"}
          </p>
        </div>
        <div className="-mr-2 flex shrink-0">
          {customer.phone && (
            <Button variant="ghost" size="icon" className="h-11 w-11" asChild>
              <a
                href={`tel:+91${localNumber(customer.phone)}`}
                aria-label={`Call ${customer.name}`}
              >
                <Phone />
              </a>
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="h-11 w-11"
            aria-label={`Edit ${customer.name}`}
            onClick={onEdit}
          >
            <Pencil />
          </Button>
        </div>
      </div>

      <div>
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-sm text-muted-foreground">
              {owed > 0 ? "Owes you" : "Owes nothing"}
            </p>
            <p className="figure mt-1 text-3xl">
              <Ticker text={formatCurrency(owed)} settled />
            </p>
          </div>
          {owed > 0 && <RemindButton name={customer.name} done={reminded} onClick={onRemind} />}
        </div>
        <p role="status" className={notice ? "mt-2 text-sm text-muted-foreground" : ""}>
          {notice}
        </p>
      </div>

      <ReceivePayment invoices={invoices} owed={owed} onSaved={onPaid} />

      <Button variant="outline" className="h-11 w-full" asChild>
        <Link to="/billing" search={{ customer: customer.id }}>
          <Receipt aria-hidden /> New bill for {customer.name.split(" ")[0]}
        </Link>
      </Button>

      {usual.length > 0 && (
        <section aria-label="Usually buys">
          <h3 className="text-[15px] font-semibold">Usually buys</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {usual.map((item) => item.name).join(", ")}
          </p>
        </section>
      )}

      <section aria-label="Bills">
        <h3 className="flex items-baseline justify-between gap-3 text-[15px] font-semibold">
          Bills
          {invoices.length > 0 && (
            <span className="text-sm font-normal text-muted-foreground">
              {invoices.length} in all, {formatCurrency(billed)}
            </span>
          )}
        </h3>
        {bills.length === 0 ? (
          <p className="mt-1 text-sm text-muted-foreground">No bills yet.</p>
        ) : (
          <ul className="mt-1.5">
            {bills.slice(0, BILLS_SHOWN).map((invoice) => {
              const due = getInvoiceOutstanding(invoice);
              return (
                <li key={invoice.id} className="border-t border-border">
                  <Link
                    to="/invoices"
                    search={{ open: invoice.id }}
                    className="-mx-2 flex min-h-12 items-center justify-between gap-3 rounded-md px-2 text-sm transition-colors hover:bg-accent"
                  >
                    <span>
                      <span className="block font-medium">{formatDate(invoice.createdAt)}</span>
                      <span className="text-muted-foreground">{invoice.id}</span>
                    </span>
                    <span className="text-right">
                      <span className="block font-medium">{formatCurrency(invoice.amount)}</span>
                      <span className={due > 0 ? "text-tint-foreground" : "text-muted-foreground"}>
                        {due <= 0
                          ? "Paid"
                          : due < invoice.amount
                            ? `${formatCurrency(due)} left`
                            : "Not paid"}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

import { cn } from "@/lib/utils";
import type { Invoice } from "@/lib/api";

const styles = {
  paid: "bg-accent-brand/15 text-accent-brand",
  pending: "bg-warning/20 text-warning",
  partial: "bg-primary/15 text-primary",
  overdue: "bg-destructive/15 text-destructive",
  sent: "bg-accent text-accent-foreground",
};

export function PaymentStatusBadge({ status }: { status: Invoice["status"] }) {
  const label = status === "partial" ? "Partial" : status.charAt(0).toUpperCase() + status.slice(1);

  return (
    <span
      className={cn(
        "inline-flex shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium",
        styles[status],
      )}
    >
      {label}
    </span>
  );
}

import { Check, Pencil, Plus } from "lucide-react";
import { useState, type ReactNode } from "react";
import { UpdateStock } from "@/components/inventory/UpdateStock";
import { Ticker } from "@/components/kit/Ticker";
import { Button } from "@/components/ui/button";
import { deleteProduct, type Product } from "@/lib/api";
import { formatCurrency } from "@/lib/currency";
import { errorText } from "@/lib/error-text";
import { formatDate } from "@/lib/format-date";
import { formatExpiryDate, getExpiryStatus } from "@/lib/inventory";
import { suggestedQty } from "@/lib/reorder";
import { cn } from "@/lib/utils";

const HISTORY_SHOWN = 6;

export function ProductDetail({
  product,
  days,
  sold,
  coming,
  supplierName,
  inOrder,
  onReorder,
  onEdit,
  onChanged,
  onDeleted,
}: {
  product: Product;
  /** Days of stock left, or null when it sells too rarely to say. */
  days: number | null;
  /** Sold in the last two weeks. */
  sold: number;
  /** Ordered and not here yet. */
  coming: number;
  supplierName?: string;
  inOrder: boolean;
  onReorder: () => void;
  onEdit: () => void;
  onChanged: () => void;
  onDeleted: () => void;
}) {
  const [updating, setUpdating] = useState(false);
  const [deleting, setDeleting] = useState<"no" | "asking" | "busy">("no");
  const [problem, setProblem] = useState<string | null>(null);
  const cost = product.costPrice ?? 0;
  const needed = product.stock <= (product.minStock ?? 10) && coming === 0;
  const expiry = getExpiryStatus(product.expiryDate);
  const history = [...(product.stockMovements ?? [])].reverse().slice(0, HISTORY_SHOWN);

  const remove = async () => {
    setDeleting("busy");
    setProblem(null);
    try {
      await deleteProduct(product.id);
      onDeleted();
    } catch (error) {
      setProblem(errorText(error, "The product was not deleted. Try again."));
      setDeleting("asking");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold leading-snug">{product.name}</h2>
          <p className="text-sm text-muted-foreground">{product.category}</p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="-mr-2 h-11 w-11 shrink-0"
          aria-label={`Edit ${product.name}`}
          onClick={onEdit}
        >
          <Pencil />
        </Button>
      </div>

      <div>
        <p className="text-sm text-muted-foreground">In stock</p>
        <p className="figure mt-1 text-3xl">
          <Ticker text={String(product.stock)} settled />
        </p>
        <p className="mt-1.5 text-sm text-muted-foreground">
          {product.stock <= 0
            ? "Sold out"
            : days === null
              ? "Sells too rarely to say how long it will last"
              : `Lasts about ${days === 1 ? "1 day" : `${days} days`} at this pace`}
          {coming > 0 && `. ${coming} more on order`}
        </p>
      </div>

      {updating ? (
        <UpdateStock product={product} onSaved={onChanged} onClose={() => setUpdating(false)} />
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" className="h-12" onClick={() => setUpdating(true)}>
            Update stock
          </Button>
          <Button
            variant={inOrder ? "secondary" : needed ? "key" : "outline"}
            className="h-12"
            aria-pressed={inOrder}
            onClick={onReorder}
          >
            {inOrder ? <Check aria-hidden /> : <Plus aria-hidden />}
            {inOrder ? "In your order" : needed ? `Order ${suggestedQty(product)}` : "Add to order"}
          </Button>
        </div>
      )}

      <dl className="text-sm">
        <Fact name="Selling price">{formatCurrency(product.price)}</Fact>
        <Fact name="You pay">
          {cost > 0
            ? `${formatCurrency(cost)}, so you make ${formatCurrency(product.price - cost)}`
            : "Not set"}
        </Fact>
        <Fact name="Sold in 14 days">{sold}</Fact>
        <Fact name="Supplier">{supplierName ?? "Not set"}</Fact>
        {product.expiryDate && (
          <Fact
            name={expiry === "expired" ? "Expired" : "Expires"}
            urgent={expiry === "expired" || expiry === "critical"}
          >
            {formatExpiryDate(product.expiryDate)}
          </Fact>
        )}
        <Fact name="Code">{[product.sku, product.barcode].filter(Boolean).join(", ")}</Fact>
      </dl>

      {history.length > 0 && (
        <section aria-label="Stock history">
          <h3 className="text-[15px] font-semibold">Stock history</h3>
          <ul className="mt-1.5 text-sm">
            {history.map((entry: { quantity: number; note: string; createdAt: string }, index) => (
              <li
                key={index}
                className="flex min-h-11 items-center justify-between gap-3 border-t border-border"
              >
                <span className="min-w-0">
                  <span className="block truncate">{entry.note}</span>
                  <span className="text-muted-foreground">{formatDate(entry.createdAt)}</span>
                </span>
                <span className="shrink-0 font-medium">
                  {entry.quantity > 0 ? `+${entry.quantity}` : entry.quantity}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="border-t border-border pt-3">
        {deleting === "no" ? (
          <Button
            variant="ghost"
            className="-ml-3 h-11 px-3 font-normal text-muted-foreground"
            onClick={() => setDeleting("asking")}
          >
            Delete this product
          </Button>
        ) : (
          <div role="group" aria-label="Delete this product">
            <p className="text-sm">
              Delete {product.name}? Old bills keep it, but this cannot be undone.
            </p>
            {problem && (
              <p role="alert" className="mt-1.5 text-sm font-medium text-destructive">
                {problem}
              </p>
            )}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Button
                variant="outline"
                className="h-11"
                disabled={deleting === "busy"}
                onClick={() => setDeleting("no")}
              >
                Keep it
              </Button>
              <Button
                variant="destructive"
                className="h-11"
                disabled={deleting === "busy"}
                onClick={() => void remove()}
              >
                {deleting === "busy" ? "Deleting…" : "Delete"}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const Fact = ({
  name,
  urgent = false,
  children,
}: {
  name: string;
  urgent?: boolean;
  children: ReactNode;
}) => (
  <div className="flex min-h-10 items-center justify-between gap-4 border-t border-border">
    <dt className="shrink-0 text-muted-foreground">{name}</dt>
    <dd className={cn("text-right font-medium", urgent && "text-tint-foreground")}>{children}</dd>
  </div>
);

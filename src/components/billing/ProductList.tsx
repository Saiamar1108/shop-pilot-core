import { Plus } from "lucide-react";
import { useMemo } from "react";
import { Stepper } from "@/components/kit/Stepper";
import { Skeleton } from "@/components/ui/skeleton";
import type { Product } from "@/lib/api";
import type { BillLine } from "@/lib/bill";
import { formatCurrency } from "@/lib/currency";

/** Best sellers first. Typing narrows the list for as long as something matches. */
export function ProductList({
  products,
  lines,
  query,
  understood,
  loading,
  onAdd,
  onQty,
}: {
  products: Product[];
  lines: BillLine[];
  query: string;
  /** Products a whole typed sentence refers to. */
  understood: string[];
  loading: boolean;
  onAdd: (product: Product, from: HTMLElement) => void;
  onQty: (productId: string, qty: number) => void;
}) {
  const shown = useMemo(() => {
    const sorted = [...products].sort(
      (a, b) => Number(b.stock > 0) - Number(a.stock > 0) || (b.sold ?? 0) - (a.sold ?? 0),
    );
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) return sorted;
    const found = sorted.filter((product) => {
      const text = `${product.name} ${product.category ?? ""}`.toLowerCase();
      return words.every((word) => text.includes(word));
    });
    if (found.length > 0) return found;
    const meant = sorted.filter((product) => understood.includes(product.id));
    return meant.length > 0 ? meant : sorted;
  }, [products, query, understood]);
  const narrowed = shown.length < products.length;

  if (loading) {
    return (
      <div className="grid gap-2 xl:grid-cols-2" aria-hidden>
        {Array.from({ length: 8 }, (_, index) => (
          <Skeleton key={index} className="h-[3.75rem]" />
        ))}
      </div>
    );
  }
  if (products.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-input px-4 py-8 text-center text-muted-foreground">
        No products yet. Add them on the Inventory page and they will show up here.
      </p>
    );
  }

  return (
    <>
      <h2 className="mb-2 text-[15px] font-semibold">
        {narrowed ? "Matching products" : "Best sellers"}
      </h2>
      <ul className="grid gap-2 xl:grid-cols-2">
        {shown.map((product) => {
          const line = lines.find((item) => item.productId === product.id);
          const text = (
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-medium">{product.name}</span>
              <span className="block text-sm text-muted-foreground">
                {formatCurrency(product.price)}
                <span
                  className={
                    product.stock <= (product.minStock ?? 10) ? "text-tint-foreground" : ""
                  }
                >
                  {product.stock > 0 ? `, ${product.stock} left` : ", sold out"}
                </span>
              </span>
            </span>
          );
          return (
            <li key={product.id}>
              {line ? (
                <div className="flex min-h-[3.75rem] items-center gap-3 rounded-lg border border-foreground bg-card py-1.5 pl-3 pr-2">
                  {text}
                  <Stepper
                    name={product.name}
                    qty={line.qty}
                    max={product.stock}
                    onChange={(qty) => onQty(product.id, qty)}
                  />
                </div>
              ) : (
                <button
                  type="button"
                  disabled={product.stock <= 0}
                  aria-label={`Add ${product.name}, ${formatCurrency(product.price)}`}
                  onClick={(event) => onAdd(product, event.currentTarget)}
                  className="group flex min-h-[3.75rem] w-full items-center gap-3 rounded-lg border border-border bg-card py-1.5 pl-3 pr-2 text-left transition-[border-color,transform] duration-100 hover:border-input active:scale-[0.985] disabled:bg-muted disabled:text-muted-foreground"
                >
                  {text}
                  {product.stock > 0 && (
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-secondary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                      <Plus className="h-4 w-4" aria-hidden />
                    </span>
                  )}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

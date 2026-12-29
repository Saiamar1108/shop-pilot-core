import { Link } from "@tanstack/react-router";
import type { Product } from "@/lib/api";
import { cn } from "@/lib/utils";

export function LowStockAlerts({ products }: { products: Product[] }) {
  return (
    <div>
      <ul className="divide-y divide-border">
        {products.map((product) => (
          <li key={product.id} className="flex items-baseline justify-between gap-3 py-2.5">
            <span className="min-w-0 truncate">{product.name}</span>
            <span
              className={cn(
                "shrink-0 font-medium",
                product.stock <= 0 ? "text-destructive" : "text-warning",
              )}
            >
              {product.stock <= 0 ? "Out of stock" : `${product.stock} left`}
            </span>
          </li>
        ))}
      </ul>
      <Link
        to="/purchase-orders"
        className="mt-3 inline-block font-medium text-primary underline-offset-4 hover:underline"
      >
        Order more stock
      </Link>
    </div>
  );
}

import { ChevronDown } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { Popup } from "@/components/kit/Popup";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createProduct, updateProduct, type Product, type Supplier } from "@/lib/api";
import { formatCurrency } from "@/lib/currency";
import { errorText } from "@/lib/error-text";
import { idOf } from "@/lib/reorder";

/** A code nobody has to invent: letters from the name and four digits. */
const newCode = (name: string) =>
  `${
    name
      .replace(/[^a-z0-9]/gi, "")
      .slice(0, 4)
      .toUpperCase() || "ITEM"
  }-${Math.floor(1000 + Math.random() * 9000)}`;

/** Adds a product, or edits the one given. Stock is changed elsewhere, on purpose. */
export function ProductDialog({
  product,
  name = "",
  categories,
  suppliers,
  onSaved,
  onClose,
}: {
  product?: Product;
  name?: string;
  categories: string[];
  suppliers: Supplier[];
  onSaved: (product: Product) => void;
  onClose: () => void;
}) {
  const [start] = useState(() => ({
    name: product?.name ?? name,
    price: product ? String(product.price) : "",
    costPrice: product?.costPrice ? String(product.costPrice) : "",
    stock: "",
    category: product?.category ?? "",
    supplier: idOf(product?.defaultSupplier),
    minStock: String(product?.minStock ?? 10),
    targetStock: String(product?.targetStock ?? 50),
    expiryDate: product?.expiryDate?.split("T")[0] ?? "",
    barcode: product?.barcode ?? "",
    sku: product?.sku ?? "",
  }));
  const [form, setForm] = useState(start);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  type Field = keyof typeof start;
  const field = (key: Field) => ({
    id: `product-${key}`,
    className: "h-11",
    value: form[key],
    onChange: (event: { target: { value: string } }) =>
      setForm((current) => ({ ...current, [key]: event.target.value })),
  });

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const price = Number(form.price);
    const costPrice = Number(form.costPrice);
    if (!(price > 0) || !(costPrice > 0)) {
      setError("Enter what you sell it for and what you pay for it, both more than 0.");
      return;
    }
    setSaving(true);
    setError(null);

    const values: Record<Field, Partial<Product>> = {
      name: { name: form.name.trim() },
      price: { price },
      costPrice: { costPrice },
      stock: { stock: Number(form.stock || 0) },
      category: { category: form.category.trim() },
      supplier: { defaultSupplier: form.supplier || null },
      minStock: { minStock: Number(form.minStock || 0) },
      targetStock: { targetStock: Number(form.targetStock || 0) },
      expiryDate: {
        expiryDate: form.expiryDate ? new Date(form.expiryDate).toISOString() : null,
      },
      barcode: { barcode: form.barcode.trim() },
      sku: { sku: form.sku.trim() || newCode(form.name) },
    };
    // An edit sends only what was changed, so it cannot undo a sale made meanwhile.
    const changed = (Object.keys(values) as Field[]).filter(
      (key) => !product || (key !== "stock" && form[key] !== start[key]),
    );
    const payload: Partial<Product> = Object.assign({}, ...changed.map((key) => values[key]));

    try {
      if (!product) onSaved(await createProduct(payload));
      else onSaved(changed.length > 0 ? await updateProduct(product.id, payload) : product);
    } catch (err) {
      setError(errorText(err, "The product was not saved. Try again."));
      setSaving(false);
    }
  };

  const profit = Number(form.price) - Number(form.costPrice);
  return (
    <Popup title={product ? `Edit ${product.name}` : "Add a product"} onClose={onClose}>
      <form className="space-y-4" onSubmit={save}>
        <Labelled for="name" text="Name">
          <Input {...field("name")} required />
        </Labelled>
        <div className="grid grid-cols-2 gap-3">
          <Labelled for="price" text="You sell it for (₹)">
            <Input
              {...field("price")}
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              required
            />
          </Labelled>
          <Labelled for="costPrice" text="You pay (₹)">
            <Input
              {...field("costPrice")}
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              required
            />
          </Labelled>
        </div>
        {form.price && form.costPrice && (
          <p
            className={
              profit < 0 ? "text-sm text-tint-foreground" : "text-sm text-muted-foreground"
            }
          >
            {profit >= 0
              ? `You make ${formatCurrency(profit)} on each one.`
              : `You lose ${formatCurrency(-profit)} on each one.`}
          </p>
        )}
        <div className={product ? "" : "grid grid-cols-2 gap-3"}>
          {!product && (
            <Labelled for="stock" text="How many you have">
              <Input
                {...field("stock")}
                type="number"
                inputMode="numeric"
                min="0"
                step="1"
                required
              />
            </Labelled>
          )}
          <Labelled for="category" text="Category">
            <Input {...field("category")} list="product-categories" required />
            <datalist id="product-categories">
              {categories.map((category) => (
                <option key={category} value={category} />
              ))}
            </datalist>
          </Labelled>
        </div>
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 text-sm font-medium [&::-webkit-details-marker]:hidden">
            Supplier, reorder levels, expiry and codes
            <ChevronDown
              className="h-4 w-4 transition-transform group-open:rotate-180"
              aria-hidden
            />
          </summary>
          <div className="space-y-4 pt-2">
            <Labelled for="supplier" text="Usual supplier">
              <select
                {...field("supplier")}
                className="h-11 w-full rounded-md border border-input bg-card px-3 text-base md:text-sm"
              >
                <option value="">None</option>
                {suppliers.map((supplier) => (
                  <option key={idOf(supplier)} value={idOf(supplier)}>
                    {supplier.supplierName}
                  </option>
                ))}
              </select>
            </Labelled>
            <div className="grid grid-cols-2 gap-3">
              <Labelled for="minStock" text="Low when it reaches">
                <Input {...field("minStock")} type="number" inputMode="numeric" min="0" step="1" />
              </Labelled>
              <Labelled for="targetStock" text="Fill back up to">
                <Input
                  {...field("targetStock")}
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="1"
                />
              </Labelled>
            </div>
            <Labelled for="expiryDate" text="Expiry date">
              <Input {...field("expiryDate")} type="date" />
            </Labelled>
            <div className="grid grid-cols-2 gap-3">
              <Labelled for="barcode" text="Barcode">
                <Input {...field("barcode")} inputMode="numeric" />
              </Labelled>
              <Labelled for="sku" text="Your code">
                <Input {...field("sku")} placeholder="Made for you" />
              </Labelled>
            </div>
          </div>
        </details>
        {error && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" className="h-12 w-full text-base" disabled={saving}>
          {saving ? "Saving…" : "Save product"}
        </Button>
      </form>
    </Popup>
  );
}

const Labelled = ({
  for: key,
  text,
  children,
}: {
  for: string;
  text: string;
  children: ReactNode;
}) => (
  <div className="space-y-1.5">
    <Label htmlFor={`product-${key}`}>{text}</Label>
    {children}
  </div>
);

import { ChevronDown } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { Popup } from "@/components/kit/Popup";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createSupplier, updateSupplier, type Supplier } from "@/lib/api";
import { errorText } from "@/lib/error-text";
import { idOf } from "@/lib/reorder";

const PHONE = /^\+?[0-9\s-]{7,15}$/; // the server's own rule, which allows landlines

/** Adds a supplier, or edits the one given. A name and a number are enough. */
export function SupplierDialog({
  supplier,
  name = "",
  onSaved,
  onClose,
}: {
  supplier?: Supplier;
  name?: string;
  onSaved: (supplier: Supplier) => void;
  onClose: () => void;
}) {
  const [form, setForm] = useState({
    supplierName: supplier?.supplierName ?? name,
    mobileNumber: supplier?.mobileNumber ?? "",
    contactPerson: supplier?.contactPerson ?? "",
    whatsAppNumber: supplier?.whatsAppNumber ?? "",
    alternateNumber: supplier?.alternateNumber ?? "",
    email: supplier?.email ?? "",
    gstNumber: supplier?.gstNumber ?? "",
    address: supplier?.address ?? "",
    city: supplier?.city ?? "",
    state: supplier?.state ?? "",
    pincode: supplier?.pincode ?? "",
    notes: supplier?.notes ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  type Field = keyof typeof form;
  const field = (key: Field) => ({
    id: `supplier-${key}`,
    value: form[key],
    onChange: (event: { target: { value: string } }) =>
      setForm((current) => ({ ...current, [key]: event.target.value })),
  });
  const input = (key: Field, text: string, extra: Record<string, unknown> = {}) => (
    <Labelled for={key} text={text}>
      <Input {...field(key)} className="h-11" {...extra} />
    </Labelled>
  );

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const values = Object.fromEntries(
      Object.entries(form).map(([key, value]) => [key, value.trim()]),
    ) as typeof form;
    if (!PHONE.test(values.mobileNumber)) {
      setError("Enter a phone number with 7 to 15 digits.");
      return;
    }
    if (values.whatsAppNumber && !PHONE.test(values.whatsAppNumber)) {
      setError("The WhatsApp number needs 7 to 15 digits. Leave it empty if it is the same.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      onSaved(
        supplier
          ? await updateSupplier(idOf(supplier), values)
          : await createSupplier({ ...values, isActive: true, preferredSupplier: false }),
      );
    } catch (err) {
      setError(errorText(err, "The supplier was not saved. Try again."));
      setSaving(false);
    }
  };

  return (
    <Popup title={supplier ? `Edit ${supplier.supplierName}` : "Add a supplier"} onClose={onClose}>
      <form className="space-y-4" onSubmit={save}>
        {input("supplierName", "Business name", { required: true })}
        {input("mobileNumber", "Phone number", { required: true, inputMode: "tel" })}
        {input("contactPerson", "Who you talk to")}
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 text-sm font-medium [&::-webkit-details-marker]:hidden">
            Other numbers, address, GST number and notes
            <ChevronDown
              className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180"
              aria-hidden
            />
          </summary>
          <div className="space-y-4 pt-2">
            {input("whatsAppNumber", "WhatsApp, if it is a different number", { inputMode: "tel" })}
            {input("alternateNumber", "Second phone number", { inputMode: "tel" })}
            {input("email", "Email", { type: "email" })}
            {input("gstNumber", "GST number")}
            {input("address", "Address")}
            <div className="grid grid-cols-2 gap-3">
              {input("city", "City")}
              {input("pincode", "PIN code", { inputMode: "numeric" })}
            </div>
            {input("state", "State")}
            <Labelled for="notes" text="Notes">
              <Textarea {...field("notes")} rows={2} />
            </Labelled>
          </div>
        </details>
        {error && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" className="h-12 w-full text-base" disabled={saving}>
          {saving ? "Saving…" : "Save supplier"}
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
    <Label htmlFor={`supplier-${key}`}>{text}</Label>
    {children}
  </div>
);

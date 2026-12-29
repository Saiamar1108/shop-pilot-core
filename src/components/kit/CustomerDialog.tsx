import { ChevronDown } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createCustomer, updateCustomer, type Customer } from "@/lib/api";
import { errorText } from "@/lib/error-text";
import { localNumber } from "@/lib/phone";

/** Adds a customer, or edits the one given. */
export function CustomerDialog({
  customer,
  name = "",
  onSaved,
  onClose,
}: {
  customer?: Customer;
  /** What was already said or typed, for a new customer. */
  name?: string;
  onSaved: (customer: Customer) => void;
  onClose: () => void;
}) {
  const [form, setForm] = useState({
    name: customer?.name ?? name,
    phone: localNumber(customer?.phone ?? ""),
    email: customer?.email ?? "",
    address: customer?.address ?? "",
    gstNumber: customer?.gstNumber ?? "",
    notes: customer?.notes ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (field: keyof typeof form, value: string) =>
    setForm((current) => ({ ...current, [field]: value }));

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!/^[6-9]\d{9}$/.test(form.phone)) {
      setError("Enter a 10-digit mobile number that starts with 6, 7, 8 or 9.");
      return;
    }
    setSaving(true);
    setError(null);
    const payload = {
      name: form.name.trim(),
      phone: form.phone,
      email: form.email.trim(),
      address: form.address.trim(),
      gstNumber: form.gstNumber.trim(),
      notes: form.notes.trim(),
    };
    try {
      onSaved(
        customer ? await updateCustomer(customer.id, payload) : await createCustomer(payload),
      );
    } catch (err) {
      setError(errorText(err, "The customer was not saved. Try again."));
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto sm:max-w-md"
        aria-describedby={undefined}
      >
        <DialogHeader>
          <DialogTitle className="text-left text-lg">
            {customer ? `Edit ${customer.name}` : "Add a customer"}
          </DialogTitle>
        </DialogHeader>
        <form className="space-y-4" onSubmit={save}>
          <div className="space-y-1.5">
            <Label htmlFor="customer-name">Name</Label>
            <Input
              id="customer-name"
              className="h-11"
              value={form.name}
              onChange={(event) => set("name", event.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="customer-phone">Mobile number</Label>
            <Input
              id="customer-phone"
              className="h-11"
              inputMode="numeric"
              value={form.phone}
              onChange={(event) => set("phone", event.target.value.replace(/\D/g, "").slice(0, 10))}
              required
            />
          </div>
          <details
            className="group"
            open={Boolean(
              customer?.email || customer?.address || customer?.gstNumber || customer?.notes,
            )}
          >
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 text-sm font-medium [&::-webkit-details-marker]:hidden">
              Email, address, GST number and notes
              <ChevronDown
                className="h-4 w-4 transition-transform group-open:rotate-180"
                aria-hidden
              />
            </summary>
            <div className="space-y-4 pt-2">
              <div className="space-y-1.5">
                <Label htmlFor="customer-email">Email</Label>
                <Input
                  id="customer-email"
                  className="h-11"
                  type="email"
                  value={form.email}
                  onChange={(event) => set("email", event.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="customer-address">Address</Label>
                <Textarea
                  id="customer-address"
                  rows={2}
                  value={form.address}
                  onChange={(event) => set("address", event.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="customer-gst">GST number</Label>
                <Input
                  id="customer-gst"
                  className="h-11"
                  value={form.gstNumber}
                  onChange={(event) => set("gstNumber", event.target.value.toUpperCase())}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="customer-notes">Notes</Label>
                <Textarea
                  id="customer-notes"
                  rows={2}
                  value={form.notes}
                  onChange={(event) => set("notes", event.target.value)}
                />
              </div>
            </div>
          </details>
          {error && (
            <p role="alert" className="text-sm font-medium text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" className="h-12 w-full text-base" disabled={saving}>
            {saving ? "Saving…" : "Save customer"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

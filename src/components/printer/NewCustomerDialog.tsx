import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createCustomer, type Customer } from "@/lib/api";
import { errorText } from "@/lib/error-text";

export function NewCustomerDialog({
  name: startName,
  onSaved,
  onClose,
}: {
  name: string;
  onSaved: (customer: Customer) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(startName);
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!/^[6-9]\d{9}$/.test(phone)) {
      setError("Enter a 10-digit mobile number that starts with 6, 7, 8 or 9.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      onSaved(
        await createCustomer({
          name: name.trim(),
          phone,
          email: email.trim(),
          address: "",
          gstNumber: "",
          notes: "",
        }),
      );
    } catch (err) {
      setError(errorText(err, "The customer was not saved. Try again."));
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle className="text-left text-xl">Add a customer</DialogTitle>
        </DialogHeader>
        <form className="space-y-4" onSubmit={save}>
          <div className="space-y-1.5">
            <Label htmlFor="new-name">Name</Label>
            <Input
              id="new-name"
              className="h-11"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-phone">Mobile number</Label>
            <Input
              id="new-phone"
              className="h-11"
              inputMode="numeric"
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-email">Email</Label>
            <Input
              id="new-email"
              className="h-11"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          {error && (
            <p role="alert" className="font-medium text-destructive">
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

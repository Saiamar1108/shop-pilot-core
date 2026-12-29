import { Store } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { PaymentQr } from "@/components/billing/PaymentQr";
import { SaveButton, Section, useSave } from "@/components/settings/parts";
import { PhotoField } from "@/components/settings/PhotoField";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateBrandingSettings, updateBusinessSettings } from "@/lib/api";
import { buildUpiPaymentUrl } from "@/lib/invoice";

const UPI = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z0-9]{2,64}$/; // the server's own rule

export type ShopForm = Record<
  | "storeName"
  | "phone"
  | "upiId"
  | "gstNumber"
  | "address"
  | "city"
  | "state"
  | "pincode"
  | "email"
  | "category"
  | "logoDataUrl"
  | "invoicePrefix",
  string
>;

/** The shop as customers see it, with the top of a bill shown while it is typed. */
export function ShopSection({
  saved,
  kept,
  onSaved,
}: {
  saved: ShopForm;
  /** Fields this page does not show, which the server would otherwise clear. */
  kept: Record<string, unknown>;
  onSaved: (form: ShopForm) => void;
}) {
  const [form, setForm] = useState(saved);
  const { state, problem, setProblem, save } = useSave();
  const changed = JSON.stringify(form) !== JSON.stringify(saved);
  const upi = form.upiId.trim();
  const goodUpi = UPI.test(upi);
  const link = useMemo(
    () => (goodUpi ? buildUpiPaymentUrl({ upiId: upi, payeeName: form.storeName, amount: 0 }) : ""),
    [goodUpi, upi, form.storeName],
  );

  const field = (key: keyof ShopForm, text: string, extra: Record<string, unknown> = {}) => (
    <div className="space-y-1.5">
      <Label htmlFor={`shop-${key}`}>{text}</Label>
      <Input
        id={`shop-${key}`}
        className="h-11"
        value={form[key]}
        onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))}
        {...extra}
      />
    </div>
  );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!form.storeName.trim()) return setProblem("Enter your shop’s name.");
    if (upi && !goodUpi)
      return setProblem("That UPI ID looks wrong. It should be like shop@okaxis.");
    const { invoicePrefix, ...business } = form;
    void save(async () => {
      await updateBusinessSettings({ business: { ...kept, ...business } });
      if (invoicePrefix !== saved.invoicePrefix) {
        await updateBrandingSettings({ branding: { invoicePrefix: invoicePrefix.trim() } });
      }
    }).then((done) => done && onSaved(form));
  };

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_18rem]">
      <Section title="Your shop" about="This goes on every bill, PDF and WhatsApp message.">
        <form onSubmit={submit} className="space-y-5">
          <PhotoField
            label="Logo"
            value={form.logoDataUrl}
            onChange={(logoDataUrl) => setForm((current) => ({ ...current, logoDataUrl }))}
            placeholder={<Store className="h-6 w-6 text-muted-foreground" aria-hidden />}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            {field("storeName", "Shop name", { required: true })}
            {field("phone", "Shop phone", { inputMode: "tel" })}
            {field("upiId", "UPI ID for payments", {
              placeholder: "shop@okaxis",
              autoCapitalize: "off",
              spellCheck: false,
            })}
            {field("gstNumber", "GST number")}
          </div>
          {field("address", "Address")}
          <div className="grid gap-4 sm:grid-cols-3">
            {field("city", "City")}
            {field("state", "State")}
            {field("pincode", "PIN code", { inputMode: "numeric" })}
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {field("email", "Shop email", { type: "email" })}
            {field("category", "Kind of shop")}
            {field("invoicePrefix", "Bill numbers start with", { maxLength: 8 })}
          </div>
          <SaveButton state={state} problem={problem} changed={changed} />
        </form>
      </Section>

      <aside aria-label="How your bill will look" className="xl:sticky xl:top-20">
        <h3 className="mb-2 text-sm text-muted-foreground">How your bill will look</h3>
        <div className="glass-card rounded-xl p-4">
          <div className="flex items-start gap-3">
            {form.logoDataUrl && (
              <img src={form.logoDataUrl} alt="" className="h-10 w-10 rounded object-cover" />
            )}
            <div className="min-w-0">
              <p className="break-words font-semibold">{form.storeName || "Your shop"}</p>
              <p className="break-words text-sm text-muted-foreground">
                {[form.address, form.city, form.state, form.pincode].filter(Boolean).join(", ")}
              </p>
              {form.phone && <p className="text-sm text-muted-foreground">{form.phone}</p>}
              {form.gstNumber && (
                <p className="text-sm text-muted-foreground">GSTIN {form.gstNumber}</p>
              )}
            </div>
          </div>
          <div className="mt-4 border-t border-border pt-4 text-center text-sm text-muted-foreground">
            {link ? (
              <>
                <PaymentQr link={link} className="mx-auto h-36 w-36 rounded-lg" />
                <p className="mt-2">Scan it with your own UPI app to check the name.</p>
              </>
            ) : (
              <p>Add your UPI ID to put a payment QR code on your bills.</p>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}

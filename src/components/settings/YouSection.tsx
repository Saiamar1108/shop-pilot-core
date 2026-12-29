import { useState, type FormEvent } from "react";
import { SaveButton, Section, useSave } from "@/components/settings/parts";
import { PhotoField } from "@/components/settings/PhotoField";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateProfileSettings } from "@/lib/api";

export type YouForm = { fullName: string; email: string; phone: string; imageDataUrl: string };

export function YouSection({
  saved,
  kept,
  shared,
  onSaved,
}: {
  saved: YouForm;
  kept: Record<string, unknown>;
  /** The demo shop: many people sign in with this email, so it cannot change. */
  shared: boolean;
  onSaved: (form: YouForm) => void;
}) {
  const [form, setForm] = useState(saved);
  const { state, problem, save } = useSave();
  const field = (key: keyof YouForm, text: string, extra: Record<string, unknown> = {}) => (
    <div className="space-y-1.5">
      <Label htmlFor={`you-${key}`}>{text}</Label>
      <Input
        id={`you-${key}`}
        className="h-11"
        value={form[key]}
        onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))}
        {...extra}
      />
    </div>
  );
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void save(() => updateProfileSettings({ profile: { ...kept, ...form } })).then(
      (done) => done && onSaved(form),
    );
  };

  return (
    <Section title="You" about="Your own account. Customers do not see this.">
      <form onSubmit={submit} className="space-y-5">
        <PhotoField
          round
          label="Photo"
          value={form.imageDataUrl}
          onChange={(imageDataUrl) => setForm((current) => ({ ...current, imageDataUrl }))}
          placeholder={form.fullName.charAt(0).toUpperCase() || "?"}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          {field("fullName", "Your name", { required: true, autoComplete: "name" })}
          {field("phone", "Your phone", { inputMode: "tel", autoComplete: "tel" })}
        </div>
        {field("email", "Email you sign in with", {
          type: "email",
          required: true,
          autoComplete: "email",
          readOnly: shared,
        })}
        {shared && (
          <p className="-mt-3 text-sm text-muted-foreground">
            Everyone uses this email for the demo shop, so it stays the same.
          </p>
        )}
        <SaveButton
          state={state}
          problem={problem}
          changed={JSON.stringify(form) !== JSON.stringify(saved)}
        />
      </form>
    </Section>
  );
}

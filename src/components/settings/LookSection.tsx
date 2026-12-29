import { useState } from "react";
import { Segmented } from "@/components/kit/Segmented";
import { Saved, Section, selectStyle, useSave } from "@/components/settings/parts";
import { Label } from "@/components/ui/label";
import { useTheme } from "@/contexts/ThemeContext";
import { updatePreferenceSettings } from "@/lib/api";

export type Look = {
  theme: string;
  currency: string;
  dateFormat: string;
  numberFormat: string;
  startPage: string;
};

const CHOICES: Array<{
  key: Exclude<keyof Look, "theme">;
  label: string;
  store: string;
  options: Array<[string, string]>;
}> = [
  {
    key: "startPage",
    label: "After signing in, open",
    store: "sp_start_page",
    options: [
      ["/dashboard", "Overview"],
      ["/billing", "Billing"],
      ["/inventory", "Inventory"],
      ["/assistant", "AI assistant"],
    ],
  },
  {
    key: "dateFormat",
    label: "Dates",
    store: "sp_date_format",
    options: [
      ["DD/MM/YYYY", "31/12/2026"],
      ["MM/DD/YYYY", "12/31/2026"],
      ["YYYY-MM-DD", "2026-12-31"],
    ],
  },
  {
    key: "numberFormat",
    label: "Big numbers",
    store: "sp_number_format",
    options: [
      ["en-IN", "10,00,000"],
      ["en-US", "1,000,000"],
      ["de-DE", "1.000.000"],
    ],
  },
  {
    key: "currency",
    label: "Money sign",
    store: "sp_currency",
    options: [
      ["INR", "₹ rupee"],
      ["USD", "$ dollar"],
      ["EUR", "€ euro"],
      ["GBP", "£ pound"],
    ],
  },
];

/** Every choice is used and saved as soon as it is made. */
export function LookSection({
  saved,
  kept,
  onSaved,
}: {
  saved: Look;
  kept: Record<string, unknown>;
  onSaved: (look: Look) => void;
}) {
  const { theme, setTheme } = useTheme();
  const [look, setLook] = useState(saved);
  const { state, problem, save } = useSave();

  const change = (next: Look) => {
    setLook(next);
    for (const choice of CHOICES) localStorage.setItem(choice.store, next[choice.key]);
    void save(
      () => updatePreferenceSettings({ preferences: { ...kept, ...next } }),
      "Used here, but not saved to your account. Try again.",
    ).then((done) => done && onSaved(next));
  };

  return (
    <Section title="Look">
      <div className="max-w-md space-y-5">
        <div className="space-y-1.5">
          <p className="text-sm font-medium">Colours</p>
          <Segmented
            label="Colours"
            options={[
              { value: "light", label: "Light" },
              { value: "dark", label: "Dark" },
              { value: "system", label: "Automatic" },
            ]}
            value={theme}
            onChange={(next) => {
              setTheme(next);
              change({ ...look, theme: next });
            }}
          />
        </div>
        {CHOICES.map((choice) => (
          <div key={choice.key} className="space-y-1.5">
            <Label htmlFor={`look-${choice.key}`}>{choice.label}</Label>
            <select
              id={`look-${choice.key}`}
              value={look[choice.key]}
              onChange={(event) => change({ ...look, [choice.key]: event.target.value })}
              className={selectStyle}
            >
              {choice.options.map(([value, text]) => (
                <option key={value} value={value}>
                  {text}
                </option>
              ))}
            </select>
            {choice.key === "currency" && look.currency !== "INR" && (
              <p className="text-sm text-muted-foreground">
                This changes the sign only. Amounts are not converted, and UPI payments are always
                in rupees.
              </p>
            )}
          </div>
        ))}
        {problem && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {problem}
          </p>
        )}
        <div className="h-5">
          <Saved show={state === "saved"} />
        </div>
      </div>
    </Section>
  );
}

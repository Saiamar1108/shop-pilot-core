import { motion } from "framer-motion";
import { Loader2 } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { Segmented } from "@/components/kit/Segmented";
import { Button } from "@/components/ui/button";
import type { Product } from "@/lib/api";
import { errorText, noReply } from "@/lib/error-text";
import { emitDataRefresh } from "@/lib/live-refresh";
import { saveStock, stockProblem, type StockAttempt, type StockMode } from "@/lib/stock";

const MODES = [
  { value: "add", label: "New stock came in" },
  { value: "count", label: "I counted it" },
] as const;

export function UpdateStock({
  product,
  onSaved,
  onClose,
}: {
  product: Product;
  onSaved: () => void;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<StockMode>("add");
  const [amount, setAmount] = useState("");
  const [saving, setSaving] = useState(false);
  // No reply came, so the change may be saved. A retry must repeat exactly that change.
  const [unsure, setUnsure] = useState(false);
  const locked = saving || unsure;
  const [problem, setProblem] = useState<string | null>(null);
  const attempt = useRef<StockAttempt | undefined>(undefined);
  const busy = useRef(false);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (busy.current) return;
    const wrong = stockProblem(amount, mode);
    setProblem(wrong);
    if (wrong) return;

    busy.current = true;
    setSaving(true);
    try {
      await saveStock(product, mode, Number(amount), attempt.current, (made) => {
        attempt.current = made;
      });
      emitDataRefresh();
      onSaved();
      onClose();
    } catch (error) {
      setUnsure(noReply(error));
      setProblem(
        noReply(error)
          ? "No reply from the server. Try again. It will not be counted twice."
          : errorText(error, "The stock was not saved. Try again."),
      );
      setSaving(false);
    } finally {
      busy.current = false;
    }
  };

  const change = (update: () => void) => {
    update();
    attempt.current = undefined;
    setProblem(null);
  };

  return (
    <motion.form
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      onSubmit={save}
      className="space-y-3"
    >
      <Segmented
        label="What changed"
        options={MODES}
        value={mode}
        onChange={(next) => !locked && change(() => setMode(next))}
      />
      <div>
        <label htmlFor="stock-amount" className="text-sm font-medium">
          {mode === "add" ? "How many arrived" : "How many are on the shelf now"}
        </label>
        <input
          id="stock-amount"
          autoFocus
          type="number"
          inputMode="numeric"
          min="0"
          value={amount}
          readOnly={locked}
          aria-invalid={Boolean(problem)}
          aria-describedby={problem ? "stock-problem" : undefined}
          onChange={(event) => change(() => setAmount(event.target.value))}
          className="mt-1.5 h-12 w-full rounded-lg border border-input bg-card px-3.5 text-lg font-semibold focus-visible:border-foreground focus-visible:outline-1 focus-visible:outline-offset-0"
        />
        {problem && (
          <p
            id="stock-problem"
            role="alert"
            className="mt-1.5 text-sm font-medium text-destructive"
          >
            {problem}
          </p>
        )}
      </div>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2">
        <Button
          type="button"
          variant="ghost"
          className="h-12 px-4"
          disabled={saving}
          onClick={() => {
            if (unsure) onSaved();
            onClose();
          }}
        >
          Cancel
        </Button>
        <Button type="submit" className="h-12 text-base font-semibold" disabled={saving}>
          {saving && <Loader2 className="animate-spin" aria-hidden />}
          {saving ? "Saving…" : unsure ? "Try again" : "Save stock"}
        </Button>
      </div>
    </motion.form>
  );
}

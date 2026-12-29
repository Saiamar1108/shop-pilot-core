import { Minus, Plus, Trash2 } from "lucide-react";
import { Ticker } from "@/components/kit/Ticker";
import { cn } from "@/lib/utils";

const button =
  "grid h-11 w-10 place-items-center rounded-md transition-[background-color,transform] duration-100 hover:bg-accent active:scale-90 disabled:pointer-events-none disabled:opacity-35 pointer-fine:h-8 pointer-fine:w-8";

/** Quantity with minus and plus. At one, minus becomes remove. */
export function Stepper({
  name,
  qty,
  max,
  onChange,
  className,
}: {
  name: string;
  qty: number;
  max: number;
  onChange: (qty: number) => void;
  className?: string;
}) {
  return (
    <div className={cn("flex shrink-0 items-center rounded-lg border border-border", className)}>
      <button
        type="button"
        className={button}
        aria-label={qty > 1 ? `One less ${name}` : `Remove ${name}`}
        onClick={() => onChange(qty - 1)}
      >
        {qty > 1 ? <Minus className="h-4 w-4" /> : <Trash2 className="h-4 w-4" />}
      </button>
      <span className="flex min-w-6 justify-center text-[15px] font-semibold">
        <Ticker text={String(qty)} settled />
      </span>
      <button
        type="button"
        className={button}
        aria-label={`One more ${name}`}
        disabled={qty >= max}
        onClick={() => onChange(qty + 1)}
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}

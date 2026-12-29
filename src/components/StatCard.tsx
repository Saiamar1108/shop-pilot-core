import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";
import { TrendingUp, TrendingDown } from "lucide-react";

const accents = {
  primary: "text-muted-foreground",
  emerald: "text-accent-brand",
  warning: "text-warning",
  destructive: "text-destructive",
};

export function StatCard({
  label,
  value: rawValue,
  change,
  icon: Icon,
  accent = "primary",
  comparisonLabel,
  id,
  className,
}: {
  label: string;
  value: string | number;
  change?: number;
  icon: LucideIcon;
  accent?: keyof typeof accents;
  comparisonLabel?: string;
  id?: string;
  className?: string;
}) {
  const value = String(rawValue);
  const up = (change ?? 0) >= 0;
  // Names, such as a best-selling product, need smaller type than figures do.
  const isText = !/\d/.test(value.slice(0, 3)) && value.length > 4;

  return (
    <div id={id} className={cn("glass-card min-w-0 rounded-xl px-4 py-3.5", className)}>
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Icon className={cn("h-4 w-4 shrink-0", accents[accent])} aria-hidden />
        <span className="min-w-0 leading-tight">{label}</span>
        {change !== undefined && (
          <span
            className={cn(
              "ml-auto flex shrink-0 items-center gap-1 text-xs font-medium",
              up ? "text-accent-brand" : "text-destructive",
            )}
          >
            {up ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
            {Math.abs(change)}%
          </span>
        )}
      </div>
      <div
        className={cn(
          "mt-2",
          isText
            ? "line-clamp-2 text-base font-semibold leading-snug"
            : "figure text-[1.375rem] sm:text-2xl",
        )}
      >
        {value}
      </div>
      {comparisonLabel && (
        <div className="mt-1 text-xs text-muted-foreground">{comparisonLabel}</div>
      )}
    </div>
  );
}

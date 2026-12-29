import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/currency";

type Day = { date: Date; amount: number };

const weekday = (date: Date, style: "long" | "short") =>
  date.toLocaleDateString("en-IN", { weekday: style });

/** Seven days of money received. Choosing a bar shows that day in the headline figure. */
export function WeekBars({
  days,
  chosen,
  onChoose,
}: {
  days: Day[];
  chosen: number;
  onChoose: (index: number) => void;
}) {
  const most = Math.max(...days.map((day) => day.amount), 1);

  return (
    <div role="group" aria-label="Money received, last 7 days" className="grid grid-cols-7 gap-1.5">
      {days.map((day, index) => {
        const active = index === chosen;
        return (
          <button
            key={day.date.toDateString()}
            type="button"
            aria-pressed={active}
            aria-label={`${weekday(day.date, "long")}, ${formatCurrency(day.amount)}`}
            onClick={() => onChoose(index)}
            className="group flex min-w-0 flex-col items-center gap-1.5 rounded-md pt-1"
          >
            <span className="relative block h-20 w-full overflow-hidden rounded-[4px] md:h-24">
              <motion.span
                className={cn(
                  "absolute inset-0 origin-bottom rounded-t-[4px] transition-colors duration-150",
                  active ? "bg-foreground" : "bg-input group-hover:bg-muted-foreground",
                )}
                initial={{ scaleY: 0 }}
                animate={{ scaleY: Math.max(day.amount / most, 0.025) }}
                transition={{ type: "spring", stiffness: 260, damping: 30 }}
              />
            </span>
            <span className={cn("text-xs", active ? "font-medium" : "text-muted-foreground")}>
              {index === days.length - 1 ? "Today" : weekday(day.date, "short")}
            </span>
          </button>
        );
      })}
    </div>
  );
}

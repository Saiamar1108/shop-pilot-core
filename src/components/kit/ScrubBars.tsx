import { motion } from "framer-motion";
import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { cn } from "@/lib/utils";

export type ScrubBar = { key: string; label: string; name: string; value: number };

/** Bars to slide along with a finger, a mouse or the arrow keys. */
export function ScrubBars({
  label,
  bars,
  chosen,
  onChoose,
  format,
}: {
  label: string;
  bars: ScrubBar[];
  chosen: number | null;
  onChoose: (index: number | null) => void;
  format: (value: number) => string;
}) {
  const [touching, setTouching] = useState(false);
  const most = Math.max(...bars.map((bar) => bar.value), 0);
  const last = bars.length - 1;

  const point = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const index = Math.floor(((event.clientX - box.left) / box.width) * bars.length);
    onChoose(Math.min(last, Math.max(0, index)));
  };
  const press = (event: KeyboardEvent) => {
    const moves: Record<string, number | null> = {
      ArrowLeft: chosen === null ? last : Math.max(0, chosen - 1),
      ArrowRight: chosen === null ? 0 : Math.min(last, chosen + 1),
      Home: 0,
      End: last,
      Escape: null,
    };
    if (!(event.key in moves)) return;
    event.preventDefault();
    onChoose(moves[event.key]);
  };

  return (
    <div>
      <div className="flex justify-end border-b border-dashed border-input pb-1 text-xs text-muted-foreground">
        {format(most)}
      </div>
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={chosen ?? last}
        aria-valuetext={
          chosen === null ? "Everything" : `${bars[chosen].name}, ${format(bars[chosen].value)}`
        }
        onKeyDown={press}
        onBlur={() => onChoose(null)}
        onPointerDown={(event) => {
          setTouching(true);
          point(event);
        }}
        onPointerMove={(event) => (touching || event.pointerType === "mouse") && point(event)}
        onPointerUp={() => setTouching(false)}
        onPointerCancel={() => setTouching(false)}
        onPointerLeave={() => {
          setTouching(false);
          onChoose(null);
        }}
        className="flex h-44 cursor-crosshair touch-pan-y items-stretch rounded-md md:h-52"
      >
        {bars.map((bar, index) => (
          <span key={bar.key} className="relative min-w-0 flex-1 overflow-hidden">
            <motion.span
              className={cn(
                "absolute inset-y-0 origin-bottom rounded-t-[4px] transition-colors duration-100",
                bars.length > 12 ? "inset-x-px" : "inset-x-[10%]",
                chosen === null || chosen === index ? "bg-foreground" : "bg-input",
              )}
              initial={{ scaleY: 0 }}
              animate={{ scaleY: most > 0 ? Math.max(bar.value / most, 0.008) : 0.008 }}
              transition={{ type: "spring", stiffness: 260, damping: 32 }}
            />
          </span>
        ))}
      </div>
      <div aria-hidden className="relative mt-1.5 flex h-5 text-xs text-muted-foreground">
        {bars.map((bar, index) => (
          <span key={bar.key} className="relative min-w-0 flex-1">
            {bar.label && (
              <span
                className={cn(
                  "absolute whitespace-nowrap",
                  index === last && bars.length > 12
                    ? "right-0"
                    : index === 0 && bars.length > 12
                      ? "left-0"
                      : "left-1/2 -translate-x-1/2",
                )}
              >
                {bar.label}
              </span>
            )}
          </span>
        ))}
      </div>
    </div>
  );
}

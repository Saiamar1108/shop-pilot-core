import { AnimatePresence, motion } from "framer-motion";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export type Rank = { id: string; name: string; detail: string; value: string; size: number };

const SHOWN = 5;

/** Names in order, each with a line showing its share of the first one. */
export function RankList({ rows, empty }: { rows: Rank[]; empty: string }) {
  const [all, setAll] = useState(false);
  if (rows.length === 0) return <p className="py-6 text-muted-foreground">{empty}</p>;
  const most = Math.max(...rows.map((row) => row.size), 1);

  return (
    <>
      <ol>
        <AnimatePresence initial={false} mode="popLayout">
          {(all ? rows : rows.slice(0, SHOWN)).map((row) => (
            <motion.li
              key={row.id}
              layout="position"
              exit={{ opacity: 0, transition: { duration: 0.12 } }}
              transition={{ type: "spring", stiffness: 480, damping: 42 }}
              className="py-2.5"
            >
              <div className="flex items-baseline justify-between gap-3 text-[15px]">
                <span className="min-w-0 truncate font-medium">{row.name}</span>
                <span className="shrink-0 font-semibold">{row.value}</span>
              </div>
              <div className="mt-1.5 flex items-center gap-3">
                <span
                  aria-hidden
                  className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary"
                >
                  <motion.span
                    className="block h-full origin-left rounded-full bg-foreground"
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: Math.max(0, row.size) / most }}
                    transition={{ type: "spring", stiffness: 260, damping: 34 }}
                  />
                </span>
                <span className="shrink-0 text-sm text-muted-foreground">{row.detail}</span>
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
      </ol>
      {rows.length > SHOWN && (
        <Button
          variant="ghost"
          className="-ml-3 mt-1 h-11 px-3"
          onClick={() => setAll((current) => !current)}
        >
          {all ? "Show fewer" : `Show all ${rows.length}`}
        </Button>
      )}
    </>
  );
}

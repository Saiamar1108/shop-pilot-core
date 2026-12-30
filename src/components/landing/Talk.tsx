import { AnimatePresence, motion } from "framer-motion";
import { useMemo, useState } from "react";
import { addOrder } from "@/lib/bill";
import { PHRASES, sampleShop } from "@/lib/sample-shop";
import { cn } from "@/lib/utils";
import { parseVoiceInvoice } from "@/lib/voice-invoice";

/** Real phrases through the app's own order reader, so what shows is what it understands. */
export function Talk() {
  const [chosen, setChosen] = useState(0);
  const heard = useMemo(() => {
    const shop = sampleShop();
    const order = parseVoiceInvoice(PHRASES[chosen], shop.customers, shop.products);
    const { lines, questions } = addOrder([], order, shop.products);
    const question = questions.find((item) => item.kind === "product");
    return { customer: order.customerName, lines, question };
  }, [chosen]);

  return (
    <section aria-labelledby="talk" className="overflow-hidden bg-background">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 md:px-6 md:py-32 lg:grid-cols-[1fr_24rem] lg:gap-16">
        <div>
          <h2 id="talk" className="max-w-md text-lg text-muted-foreground">
            Talk to it the way you talk at the counter. Tap one and see what it understands.
          </h2>
          <div className="mt-6 grid justify-items-start gap-1 md:mt-8">
            {PHRASES.map((phrase, index) => (
              <button
                key={phrase}
                type="button"
                aria-pressed={index === chosen}
                onClick={() => setChosen(index)}
                className={cn(
                  "min-h-12 origin-left text-left text-[1.7rem] font-semibold leading-tight tracking-tight transition-[color,transform] duration-200 md:text-5xl md:leading-[1.2]",
                  index === chosen
                    ? "text-tint-foreground md:translate-x-4"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                “{phrase}”
              </button>
            ))}
          </div>
        </div>
        <div aria-live="polite" className="min-h-56 self-center">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={chosen}
              initial={{ opacity: 0, y: 24, rotate: 2 }}
              animate={{ opacity: 1, y: 0, rotate: 0 }}
              exit={{ opacity: 0, x: 60, y: -40, rotate: 10, transition: { duration: 0.16 } }}
              transition={{ type: "spring", stiffness: 420, damping: 30 }}
              className="rounded-t-lg bg-muted px-5 pb-6 pt-5"
            >
              <p className="text-sm text-muted-foreground">{heard.customer ?? "On the bill"}</p>
              <ul>
                {heard.lines.map((line, index) => (
                  <motion.li
                    key={line.productId}
                    initial={{ opacity: 0, x: -14 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.08 + index * 0.07, duration: 0.2, ease: "easeOut" }}
                    className="flex items-baseline gap-3 pt-3 text-lg"
                  >
                    <span className="w-7 shrink-0 text-3xl font-semibold leading-none">
                      {line.qty}
                    </span>
                    {line.name}
                  </motion.li>
                ))}
              </ul>
              {heard.question?.kind === "product" && (
                <div className="mt-4 rounded-lg bg-tint p-3 text-tint-foreground">
                  <p className="font-semibold">Which one is “{heard.question.said}”?</p>
                  <p className="mt-1 text-sm">
                    {heard.question.options.map((option) => option.name).join(", or ")}. It asks,
                    and never guesses.
                  </p>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

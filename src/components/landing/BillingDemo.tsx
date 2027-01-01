import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef } from "react";
import type { TryBilling } from "@/components/landing/use-try-billing";
import { BillLines } from "@/components/billing/BillLines";
import { OrderBox } from "@/components/billing/OrderBox";
import { PaymentPanel } from "@/components/billing/PaymentPanel";
import { Ticker } from "@/components/kit/Ticker";
import { Button } from "@/components/ui/button";
import { billTotal } from "@/lib/bill";
import { formatCurrency } from "@/lib/currency";
import { buildUpiPaymentUrl } from "@/lib/invoice";
import { EXAMPLES, QUICK } from "@/lib/sample-shop";

const HEADER_HEIGHT = 56;
const PAUSE_MS = 500;

/** The app's billing screen, working on a shop that exists only in this browser tab. */
export function BillingDemo({ demo }: { demo: TryBilling }) {
  const { invoice, paid, lines, customer, question, speech } = demo;
  const total = billTotal(lines);
  const card = useRef<HTMLElement>(null);
  const stage = invoice ? `${invoice.id}-${paid}` : "order";

  // On a phone the button that moves things on sits below what it changes.
  const shownStage = useRef(stage);
  useEffect(() => {
    if (shownStage.current === stage) return;
    shownStage.current = stage;
    const top = card.current?.getBoundingClientRect().top ?? 0;
    if (top < HEADER_HEIGHT) card.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [stage]);
  const example = EXAMPLES[demo.bills % EXAMPLES.length];

  // The first example plays by itself once the card is properly in view, and only if
  // the visitor has not started already.
  const touched = useRef(false);
  const start = useRef(() => {});
  start.current = () => {
    if (touched.current || demo.typed || lines.length || invoice || speech.listening) return;
    touched.current = true;
    demo.play(example);
  };
  const still = useReducedMotion();
  useEffect(() => {
    if (still || !card.current) return;
    let timer: ReturnType<typeof setTimeout>;
    const begin = () => {
      // Not behind the entrance, where nobody would see it.
      if ("arrived" in document.documentElement.dataset) start.current();
      else timer = setTimeout(begin, PAUSE_MS);
    };
    const watcher = new IntersectionObserver(
      ([entry]) => {
        clearTimeout(timer);
        if (entry.isIntersecting) timer = setTimeout(begin, PAUSE_MS);
      },
      { threshold: 0.6 },
    );
    watcher.observe(card.current);
    return () => {
      clearTimeout(timer);
      watcher.disconnect();
    };
  }, [still]);
  const link = invoice
    ? buildUpiPaymentUrl({
        upiId: "freshmart@example", // no bank uses "example", so nobody can be paid by mistake
        payeeName: "Sample shop",
        amount: invoice.pendingAmount,
        note: invoice.id,
      })
    : "";

  return (
    <section
      ref={card}
      id="try"
      aria-label="Try billing"
      onPointerDown={() => (touched.current = true)}
      onFocus={() => (touched.current = true)}
      className="flex min-h-[31rem] scroll-mt-20 flex-col rounded-2xl bg-card text-card-foreground shadow-lg"
    >
      <div className="border-b border-border p-4">
        <OrderBox
          value={speech.listening ? speech.words : demo.typed}
          listening={speech.listening}
          placeholder={invoice ? "Next customer’s order" : undefined}
          onType={demo.type}
          onSubmit={() => demo.take(demo.typed)}
          onListen={speech.start}
          onStop={speech.stop}
          language={demo.language}
          onLanguage={demo.setLanguage}
        />
        <p role="status" className="text-sm font-medium text-destructive">
          {demo.notice && <span className="block pt-2">{demo.notice}</span>}
        </p>
        {question && <Ask demo={demo} />}
      </div>

      {invoice ? (
        <>
          <div className="flex-1 px-4 md:px-5">
            <PaymentPanel
              key={invoice.id}
              invoice={invoice}
              lines={lines}
              paid={paid}
              method={demo.method}
              onMethod={demo.setMethod}
              link={link}
            />
          </div>
          <div className="border-t border-border p-4">
            <Button
              variant="key"
              className="h-12 w-full text-base font-semibold"
              onClick={paid ? demo.startNext : demo.markPaid}
            >
              {paid ? "Bill the next customer" : "Mark as paid"}
            </Button>
            {!paid && (
              <Button variant="ghost" className="mt-1 h-11 w-full" onClick={demo.startNext}>
                They will pay later
              </Button>
            )}
          </div>
        </>
      ) : lines.length === 0 ? (
        <div className="flex flex-1 flex-col justify-center p-4 text-center md:p-6">
          <p className="text-muted-foreground">Say this, type it, or let it play:</p>
          <button
            type="button"
            disabled={demo.typed.length > 0}
            onClick={() => demo.play(example)}
            className="mx-auto mt-2 text-balance rounded-lg px-3 py-2 text-xl font-semibold leading-snug transition-colors hover:bg-accent active:scale-[0.99] disabled:text-muted-foreground md:text-2xl"
          >
            “{example}”
          </button>
          <Button
            variant="key"
            className="mx-auto mt-4 h-12 px-6 text-base font-semibold"
            disabled={demo.typed.length > 0}
            onClick={() => demo.play(example)}
          >
            Play it
          </Button>
          <p className="mt-6 text-sm text-muted-foreground">Or tap what is being bought</p>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            {QUICK.map(([id, name]) => (
              <Button
                key={id}
                variant="outline"
                className="h-11 font-normal"
                onClick={() => demo.add(id)}
              >
                {name}
              </Button>
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className="flex-1 px-4 md:px-5">
            <div className="-mx-4 flex min-h-14 items-center justify-between gap-3 border-b border-border px-4 md:-mx-5 md:px-5">
              <label htmlFor="try-customer" className="text-sm text-muted-foreground">
                Customer
              </label>
              <select
                id="try-customer"
                value={customer?.id ?? ""}
                onChange={(event) => demo.pickCustomer(event.target.value)}
                className="h-11 max-w-[60%] rounded-md border border-input bg-card px-3 text-base font-semibold md:text-sm"
              >
                <option value="" disabled>
                  Who is buying?
                </option>
                {demo.shop.customers.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>
            <BillLines
              lines={lines}
              fresh={demo.fresh}
              batch={demo.batch}
              maxQty={(id) => demo.shop.products.find((item) => item.id === id)?.stock ?? 0}
              onQty={demo.changeQty}
              onPrice={demo.changePrice}
            />
          </div>
          <div className="border-t border-border p-4 md:px-5">
            <div className="flex items-end justify-between gap-3">
              <span className="text-sm text-muted-foreground">Total</span>
              <span className="figure text-2xl md:text-3xl">
                <Ticker text={formatCurrency(total)} settled />
              </span>
            </div>
            <Button
              variant="key"
              className="mt-2 h-12 w-full text-base font-semibold"
              onClick={demo.create}
            >
              Create bill
            </Button>
          </div>
        </>
      )}
    </section>
  );
}

/** What was not clear, settled with one tap, exactly as in the app. */
function Ask({ demo }: { demo: TryBilling }) {
  const question = demo.question!;
  const skip = { label: "Skip", run: () => demo.answer() };
  const { text, choices } =
    question.kind === "product"
      ? {
          text: question.note ?? `Which one is “${question.said}”?`,
          choices: [
            ...question.options.map((option) => ({
              label: option.name,
              run: () => demo.answer({ productId: option.productId, qty: question.qty }),
            })),
            skip,
          ],
        }
      : question.kind === "customer"
        ? {
            text: "Who is it?",
            choices: question.options.map((option) => ({
              label: option.name,
              run: () => demo.pickCustomer(option.id),
            })),
          }
        : question.kind === "unknown"
          ? { text: `“${question.said}” is not in this sample shop.`, choices: [skip] }
          : {
              text:
                question.left > 0
                  ? `Only ${question.left} more of ${question.name} in stock.`
                  : `No more ${question.name} in stock.`,
              choices: [
                ...(question.left > 0
                  ? [
                      {
                        label: `Add ${question.left}`,
                        run: () =>
                          demo.answer({ productId: question.productId, qty: question.left }),
                      },
                    ]
                  : []),
                skip,
              ],
            };

  return (
    <motion.div
      key={text}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      className="mt-3 rounded-lg bg-tint p-3 text-tint-foreground"
    >
      <p className="text-sm font-medium">{text}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {choices.map((choice) => (
          <Button
            key={choice.label}
            variant="outline"
            className="h-11 bg-card text-foreground"
            onClick={choice.run}
          >
            {choice.label}
          </Button>
        ))}
      </div>
    </motion.div>
  );
}

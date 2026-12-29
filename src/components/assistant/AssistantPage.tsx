import { Link, useNavigate } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { ArrowUp, Mic, Square } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { RemindButton } from "@/components/kit/RemindButton";
import { Button } from "@/components/ui/button";
import { useReminder } from "@/hooks/use-reminder";
import { useSpeech } from "@/hooks/use-speech";
import {
  getCustomers,
  getInvoices,
  getProducts,
  getPurchaseOrders,
  getSettings,
  postAiChat,
  type BusinessProfile,
  type Customer,
} from "@/lib/api";
import { answerFor, type Answer, type AskShop } from "@/lib/ask";
import { keepChat, keptChat, type ChatMessage } from "@/lib/chat";
import { whoOwes } from "@/lib/day-book";
import { keepBasket, keptBasket, suggestedQty } from "@/lib/reorder";
import { cn } from "@/lib/utils";

type Shop = AskShop & { customers: Customer[]; business: BusinessProfile };

const SUGGESTIONS = [
  "How is my shop doing today?",
  "Who owes me money?",
  "What should I reorder?",
  "What sells the most?",
  "How much profit did I make?",
];

async function loadShop(): Promise<Shop> {
  const [invoices, products, orders, customers, settings] = await Promise.all([
    getInvoices(),
    getProducts(),
    getPurchaseOrders(),
    getCustomers(),
    getSettings(),
  ]);
  return { invoices, products, orders, customers, business: settings.business };
}

const asText = (message: ChatMessage) =>
  message.from === "shop" ? message.answer.text : message.from === "problem" ? "" : message.text;

export function AssistantPage() {
  const [messages, setMessages] = useState<ChatMessage[]>(keptChat);
  const [typed, setTyped] = useState("");
  const [thinking, setThinking] = useState(false);
  const [shop, setShop] = useState<Shop | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLInputElement>(null);
  const busy = useRef(false);

  useEffect(() => keepChat(messages), [messages]);
  useEffect(() => {
    // Asking loads it again if this fails, so there is nothing to report yet.
    loadShop().then(setShop, () => undefined);
  }, []);
  useEffect(() => {
    if (messages.length > 0) end.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [messages, thinking]);

  const add = (message: ChatMessage) => setMessages((current) => [...current, message]);

  const ask = useCallback(
    async (text: string) => {
      const question = text.trim();
      if (!question || busy.current) return;
      busy.current = true;
      setTyped("");
      const history = messages
        .filter((message) => asText(message))
        .slice(-7)
        .map((message) => ({
          role: message.from === "you" ? ("user" as const) : ("assistant" as const),
          text: asText(message),
        }));
      add({ from: "you", text: question });
      setThinking(true);
      try {
        // Fresh figures when they can be had, and the last ones when they cannot.
        const latest = await loadShop().catch(() => shop);
        if (latest) setShop(latest);
        const answer = latest && answerFor(question, latest, new Date());
        if (answer) {
          add({ from: "shop", answer });
          return;
        }
        const reply = await postAiChat(question, [...history, { role: "user", text: question }]);
        const said = (reply.reply ?? reply.message ?? "").replace(/\*\*|^#+\s*/gm, "").trim();
        add(said ? { from: "server", text: said } : { from: "problem", question });
      } catch {
        add({ from: "problem", question });
      } finally {
        busy.current = false;
        setThinking(false);
      }
    },
    [messages, shop],
  );

  const speech = useSpeech((heard) => void ask(heard));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void ask(typed);
  };

  return (
    <DashboardLayout title="AI assistant" fill>
      <div className="mx-auto flex h-full max-w-3xl flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 md:px-6">
          {messages.length === 0 ? (
            <div className="flex min-h-full flex-col justify-end">
              <h2 className="text-xl font-semibold">What do you want to know?</h2>
              <p className="mt-1 text-muted-foreground">
                Ask about sales, stock or dues. Answers come from your own bills.
              </p>
              <ul className="mt-5">
                {SUGGESTIONS.map((question) => (
                  <li key={question}>
                    <button
                      type="button"
                      onClick={() => void ask(question)}
                      className="flex min-h-[3.25rem] w-full items-center border-t border-border text-left font-medium transition-[padding] duration-150 hover:pl-2 active:bg-accent"
                    >
                      {question}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <ol className="space-y-5" aria-live="polite">
              {messages.map((message, index) => (
                <motion.li
                  key={index}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18, ease: "easeOut" }}
                  className={message.from === "you" ? "flex justify-end" : undefined}
                >
                  {message.from === "you" && (
                    <p className="max-w-[85%] rounded-2xl rounded-br-md bg-secondary px-4 py-2.5">
                      <span className="sr-only">You asked: </span>
                      {message.text}
                    </p>
                  )}
                  {message.from === "server" && (
                    <p className="max-w-[60ch] whitespace-pre-wrap leading-relaxed">
                      {message.text}
                    </p>
                  )}
                  {message.from === "problem" && (
                    <div>
                      <p>
                        That question needs the assistant’s server, and it did not reply. Try again,
                        or ask one of the questions below, which work without it.
                      </p>
                      <Button
                        variant="outline"
                        className="mt-3 h-11"
                        disabled={thinking}
                        onClick={() => void ask(message.question)}
                      >
                        Try again
                      </Button>
                    </div>
                  )}
                  {message.from === "shop" && shop && (
                    <AnswerCard answer={message.answer} shop={shop} />
                  )}
                </motion.li>
              ))}
            </ol>
          )}
          {thinking && (
            <p role="status" className="mt-5 flex items-center gap-1.5 text-muted-foreground">
              <span className="sr-only">Looking it up</span>
              {[0, 0.15, 0.3].map((delay) => (
                <span
                  key={delay}
                  aria-hidden
                  className="h-2 w-2 rounded-full bg-muted-foreground motion-safe:animate-pulse"
                  style={{ animationDelay: `${delay}s` }}
                />
              ))}
            </p>
          )}
          <div ref={end} />
        </div>

        <div className="shrink-0 border-t border-border bg-background px-4 pb-3 pt-3 md:px-6 lg:pb-5">
          {messages.length > 0 && (
            <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:px-0">
              {SUGGESTIONS.map((question) => (
                <Button
                  key={question}
                  variant="outline"
                  className="h-11 shrink-0 font-normal pointer-fine:h-9"
                  disabled={thinking}
                  onClick={() => void ask(question)}
                >
                  {question}
                </Button>
              ))}
            </div>
          )}
          <form onSubmit={submit} className="relative">
            <input
              ref={box}
              value={speech.listening ? speech.words : typed}
              readOnly={speech.listening}
              onChange={(event) => setTyped(event.target.value)}
              aria-label="Your question"
              placeholder={speech.listening ? "Listening…" : "Ask about your shop"}
              autoComplete="off"
              enterKeyHint="send"
              className="h-12 w-full rounded-lg border border-input bg-card pl-3.5 pr-24 text-base transition-colors placeholder:text-muted-foreground focus-visible:border-foreground focus-visible:outline-1 focus-visible:outline-offset-0"
            />
            <div className="absolute inset-y-0 right-0.5 flex items-center">
              {typed.trim() && !speech.listening && (
                <button
                  type="submit"
                  aria-label="Ask"
                  disabled={thinking}
                  className="grid h-11 w-11 place-items-center rounded-md transition-transform hover:bg-secondary active:scale-90 disabled:opacity-40"
                >
                  <ArrowUp className="h-5 w-5" aria-hidden />
                </button>
              )}
              <button
                type="button"
                aria-label={speech.listening ? "Stop listening" : "Ask by voice"}
                aria-pressed={speech.listening}
                disabled={thinking}
                onClick={speech.listening ? speech.stop : speech.start}
                className={cn(
                  "grid h-11 w-11 place-items-center rounded-md transition-[background-color,transform] duration-100 active:scale-90 disabled:opacity-40",
                  speech.listening ? "bg-key text-key-foreground" : "hover:bg-secondary",
                )}
              >
                {speech.listening ? (
                  <Square className="h-4 w-4" fill="currentColor" aria-hidden />
                ) : (
                  <Mic className="h-5 w-5" aria-hidden />
                )}
              </button>
            </div>
          </form>
          {speech.problem && (
            <p role="alert" className="mt-1.5 text-sm font-medium text-destructive">
              {speech.problem}
            </p>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}

/** An answer from the shop's own figures, with the thing to do about it. */
function AnswerCard({ answer, shop }: { answer: Answer; shop: Shop }) {
  const navigate = useNavigate();
  const { reminded, notice, remind } = useReminder();

  const order = () => {
    const basket = { ...keptBasket() };
    for (const row of answer.rows) {
      const product = shop.products.find((item) => item.id === row.id);
      if (product) basket[row.id] ??= { qty: suggestedQty(product) };
    }
    keepBasket(basket);
    void navigate({ to: "/purchase-orders", search: { review: true } });
  };
  const remindOne = (customerId: string) => {
    const debt = whoOwes(shop.invoices, new Date()).find((item) => item.customerId === customerId);
    const phone = shop.customers.find((item) => item.id === customerId)?.phone ?? "";
    if (debt) remind(debt, phone, shop.business);
  };

  return (
    <div>
      <p className="max-w-[60ch] leading-relaxed">{answer.text}</p>
      {answer.rows.length > 0 && (
        <ul className="glass-card mt-3 overflow-hidden rounded-xl px-4 text-[15px]">
          {answer.rows.map((row) => (
            <li
              key={row.id}
              className="flex min-h-14 items-center gap-3 border-t border-border py-1.5 first:border-t-0"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{row.name}</span>
                <span className="text-sm text-muted-foreground">{row.detail}</span>
              </span>
              <span className="font-semibold">{row.value}</span>
              {answer.kind === "owed" && (
                <RemindButton
                  name={row.name}
                  done={reminded.has(row.id)}
                  onClick={() => remindOne(row.id)}
                />
              )}
            </li>
          ))}
        </ul>
      )}
      {notice && (
        <p role="status" className="mt-2 text-sm text-muted-foreground">
          {notice}
        </p>
      )}
      {answer.kind === "order" && answer.rows.length > 0 && (
        <Button variant="key" className="mt-3 h-11 px-5" onClick={order}>
          {answer.rows.length === 1 ? "Order it" : `Order these ${answer.rows.length}`}
        </Button>
      )}
      {(answer.kind === "sellers" || answer.kind === "profit") && (
        <Button variant="outline" className="mt-3 h-11 px-5" asChild>
          <Link to="/analytics">See more in Analytics</Link>
        </Button>
      )}
    </div>
  );
}

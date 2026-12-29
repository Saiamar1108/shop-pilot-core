import { createFileRoute } from "@tanstack/react-router";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "framer-motion";
import { Mic, Square } from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { PaymentQr } from "@/components/billing/PaymentQr";
import { DashboardLayout } from "@/components/DashboardLayout";
import { MachineKey } from "@/components/printer/MachineKey";
import { NewCustomerDialog } from "@/components/printer/NewCustomerDialog";
import { PickDialog } from "@/components/printer/PickDialog";
import { printDelay, Receipt } from "@/components/printer/Receipt";
import { useAuth } from "@/contexts/AuthContext";
import { useSpeech } from "@/hooks/use-speech";
import {
  createInvoice,
  getCustomers,
  getInvoices,
  getProducts,
  getSettings,
  updateInvoicePayment,
  type BusinessProfile,
  type Customer,
  type Invoice,
  type Product,
} from "@/lib/api";
import { requireAuth } from "@/lib/auth-guard";
import {
  addOrder,
  addProduct,
  billTotal,
  usualItems,
  type BillLine,
  type Question,
} from "@/lib/bill";
import { clearDraft, loadDraft, saveDraft } from "@/lib/bill-storage";
import { formatCurrency } from "@/lib/currency";
import { errorText, noReply, stockShortage } from "@/lib/error-text";
import { thud } from "@/lib/feel";
import { formatDate } from "@/lib/format-date";
import {
  downloadInvoicePDF,
  generateInvoiceWhatsAppMessage,
  openWhatsApp,
  paymentLinkFor,
} from "@/lib/invoice";
import { emitDataRefresh } from "@/lib/live-refresh";
import { cn } from "@/lib/utils";
import { parseVoiceInvoice } from "@/lib/voice-invoice";

export const Route = createFileRoute("/billing")({
  ssr: false, // the session lives in the browser, so the server cannot check it
  beforeLoad: requireAuth,
  // ?repeatInvoice=INV-2026-0001 opens the page with that order already filled in
  validateSearch: (search: Record<string, unknown>): { repeatInvoice?: string } =>
    typeof search.repeatInvoice === "string" ? { repeatInvoice: search.repeatInvoice } : {},
  head: () => ({ meta: [{ title: "Billing — ShopPilot AI" }] }),
  component: BillingPage,
});

type Step = "open" | "saving" | "unpaid" | "paying" | "paid";
type Flight = { id: string; text: string; from: DOMRect; to: DOMRect; order: number };
type Picking = { kind: "customer" } | { kind: "product"; qty: number; said: string };

const newId = (): string =>
  crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;

function BillingPage() {
  const { shop } = useAuth();
  const still = useReducedMotion();
  const { repeatInvoice } = Route.useSearch();
  const navigate = Route.useNavigate();

  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [business, setBusiness] = useState<BusinessProfile | null>(null);
  const [catalog, setCatalog] = useState<"loading" | "ready" | "failed">("loading");

  const [requestId, setRequestId] = useState(newId);
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [lines, setLines] = useState<BillLine[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [step, setStep] = useState<Step>("open");
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [method, setMethod] = useState<"UPI" | "Cash">("UPI");

  const [typed, setTyped] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [picking, setPicking] = useState<Picking | null>(null);
  const [newCustomer, setNewCustomer] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string[]>([]);
  const [flights, setFlights] = useState<Flight[]>([]);

  const slip = useRef<HTMLInputElement>(null);
  const paperArea = useRef<HTMLDivElement>(null);
  const busy = useRef(false); // blocks a second tap before React has re-rendered

  const customer = customers.find((item) => item.id === customerId) ?? null;
  const total = billTotal(lines);
  const usual = useMemo(
    () => (customerId ? usualItems(customerId, invoices, products) : []),
    [customerId, invoices, products],
  );
  const recentCustomers = useMemo(() => {
    const seen = new Map<string, string>();
    for (const item of [...invoices].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
      if (!seen.has(item.customerId)) seen.set(item.customerId, item.customer);
      if (seen.size === 3) break;
    }
    return [...seen].map(([id, name]) => ({ id, name }));
  }, [invoices]);

  const loadCatalog = useCallback(async () => {
    try {
      const [productData, customerData, invoiceData, settings] = await Promise.all([
        getProducts(),
        getCustomers(),
        getInvoices(),
        getSettings(),
      ]);
      setProducts(productData);
      setCustomers(customerData);
      setInvoices(invoiceData);
      setBusiness(settings.business);
      setCatalog("ready");
    } catch {
      setCatalog((current) => (current === "ready" ? "ready" : "failed"));
    }
  }, []);

  useEffect(() => void loadCatalog(), [loadCatalog]);

  // A bill survives a reload or a dead battery, with the id that keeps a retry safe.
  const restored = useRef(false);
  useEffect(() => {
    if (!shop || restored.current) return;
    restored.current = true;
    const draft = loadDraft(shop.id);
    if (!draft) return;
    setRequestId(draft.requestId);
    setCustomerId(draft.customerId);
    setLines(draft.lines);
    setNotice("Your unfinished bill is back.");
  }, [shop]);
  useEffect(() => {
    if (!shop || !restored.current) return;
    if (step === "open" && lines.length > 0) saveDraft(shop.id, { requestId, customerId, lines });
    else if (step !== "saving") clearDraft();
  }, [shop, step, requestId, customerId, lines]);

  const startNext = () => {
    setRequestId(newId());
    paperArea.current?.scrollTo({ top: 0 });
    setCustomerId(null);
    setLines([]);
    setQuestions([]);
    setInvoice(null);
    setStep("open");
    setFresh([]);
    setMethod("UPI");
    setProblem(null);
    setNotice(null);
  };

  /** Adds an order to the bill, starting the next bill first if this one is finished. */
  const take = (text: string) => {
    const said = text.trim();
    if (!said || step === "saving" || step === "paying") return;
    setTyped("");
    setProblem(null);
    setNotice(null);

    if (catalog !== "ready") {
      setTyped(said);
      setProblem("Your products are still loading. Try again in a moment.");
      return;
    }

    const scanned = products.find((product) => product.barcode && product.barcode === said);
    const order = scanned ? null : parseVoiceInvoice(said, customers, products);

    if (order?.action) {
      if (order.action === "next_customer" || order.action === "clear") startNext();
      else if (order.action === "generate_invoice" && step === "open") void tear();
      else if (order.action === "mark_paid" && step === "unpaid") void markPaid();
      else if (order.action === "send" && invoice) sendOnWhatsApp();
      else if (order.action === "download" && invoice) void savePdf();
      else setNotice("There is no finished bill to do that with yet.");
      return;
    }

    const continuing = step === "open";
    if (!continuing) startNext();
    const before = continuing ? lines : [];

    if (scanned) {
      const result = addProduct(before, scanned.id, 1, products);
      print(before, result.lines);
      if (result.question) setQuestions((current) => [...current, result.question!]);
      return;
    }

    const result = addOrder(before, order!, products);
    if (order!.customerId) setCustomerId(order!.customerId);
    print(before, result.lines);
    setQuestions((current) => [...(continuing ? current : []), ...result.questions]);
  };

  /** Puts new lines on the paper and sends each name flying to its place. */
  const print = (before: BillLine[], after: BillLine[]) => {
    setLines(after);
    setFresh(
      after
        .filter((line) => before.find((old) => old.productId === line.productId)?.qty !== line.qty)
        .map((line) => line.productId),
    );
  };

  useLayoutEffect(() => {
    const area = paperArea.current;
    if (!area || fresh.length === 0) return;
    area.scrollTop = area.scrollHeight;
    const from = slip.current?.getBoundingClientRect();
    if (still || !from) return;
    setFlights(
      fresh.flatMap((productId, order) => {
        const to = area.querySelector(`[data-line="${productId}"]`)?.getBoundingClientRect();
        const name = lines.find((line) => line.productId === productId)?.name;
        return to && name
          ? [{ id: `${requestId}-${productId}-${Date.now()}`, text: name, from, to, order }]
          : [];
      }),
    );
    // only when a new set of lines starts printing
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fresh]);

  // A question takes space from the paper. Keep the total in sight.
  const asking = questions.length > 0;
  useLayoutEffect(() => {
    const area = paperArea.current;
    if (area && asking) area.scrollTop = area.scrollHeight;
  }, [asking]);

  // Once the bill is torn, bring the amount and the QR code into view.
  useEffect(() => {
    if (step !== "unpaid") return;
    const timer = setTimeout(
      () => {
        const amount = paperArea.current?.querySelector("[data-amount]");
        amount?.scrollIntoView({ block: "start", behavior: still ? "auto" : "smooth" });
      },
      still ? 0 : 480,
    );
    return () => clearTimeout(timer);
  }, [step, still]);

  const speech = useSpeech(take);

  const tear = async () => {
    if (busy.current) return;
    if (lines.length === 0) {
      setNotice("Say or type what is being bought first.");
      slip.current?.focus();
      return;
    }
    if (!customerId) {
      setPicking({ kind: "customer" });
      return;
    }

    busy.current = true;
    setStep("saving");
    setProblem(null);
    setNotice(null);
    try {
      const saved = await createInvoice({
        requestId,
        customer: customerId,
        lineItems: lines.map((line) => ({
          product: line.productId,
          quantity: line.qty,
          unitPrice: line.price,
        })),
        taxRate: 0,
      });
      setInvoice(saved);
      setQuestions([]);
      setStep(saved.status === "paid" ? "paid" : "unpaid");
      emitDataRefresh();
      void loadCatalog();
    } catch (error) {
      setStep("open");
      const shortage = stockShortage(error);
      if (shortage) setQuestions((current) => [{ kind: "short", ...shortage }, ...current]);
      else
        setProblem(
          noReply(error)
            ? "No reply from the server, so this bill may not be saved. Tap Tear bill again. It will not be billed twice."
            : errorText(error, "This bill was not saved. Tap Tear bill to try again."),
        );
      void loadCatalog();
    } finally {
      busy.current = false;
    }
  };

  const markPaid = async () => {
    if (!invoice || busy.current) return;
    busy.current = true;
    setStep("paying");
    setProblem(null);
    try {
      setInvoice(
        await updateInvoicePayment(invoice._id ?? invoice.id, {
          status: "paid",
          paymentMethod: method,
        }),
      );
      setStep("paid");
      setTimeout(thud, still ? 0 : 320);
      emitDataRefresh();
      void loadCatalog();
    } catch (error) {
      setStep("unpaid");
      setProblem(errorText(error, "Not marked as paid yet. Check the connection and tap again."));
    } finally {
      busy.current = false;
    }
  };

  const sendOnWhatsApp = () => {
    if (!invoice || !business) return;
    try {
      openWhatsApp(
        customer?.phone ?? "",
        generateInvoiceWhatsAppMessage({ invoice, business, customer }),
      );
    } catch {
      setProblem(`${invoice.customer} has no mobile number saved. Add it on the Customers page.`);
    }
  };

  const savePdf = async () => {
    if (!invoice || !business) return;
    try {
      await downloadInvoicePDF({ invoice, business, customerName: invoice.customer });
    } catch {
      setProblem("The PDF could not be made. Try again.");
    }
  };

  useEffect(() => {
    if (!repeatInvoice || catalog !== "ready") return;
    const previous = invoices.find((item) => item.id === repeatInvoice);
    if (previous) {
      startNext();
      setCustomerId(previous.customerId);
      let next: BillLine[] = [];
      const problems: Question[] = [];
      for (const item of previous.lineItems) {
        const result = addProduct(next, item.productId, item.quantity, products);
        next = result.lines;
        if (result.question) problems.push(result.question);
      }
      print([], next);
      setQuestions(problems);
    } else {
      setProblem(`Invoice ${repeatInvoice} was not found.`);
    }
    void navigate({ search: {}, replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repeatInvoice, catalog]);

  const answer = (change?: { productId: string; qty: number }) => {
    setQuestions((current) => current.slice(1));
    if (!change) return;
    const result = addProduct(lines, change.productId, change.qty, products);
    print(lines, result.lines);
    if (result.question) setQuestions((current) => [result.question!, ...current]);
  };

  // One question at a time, and the most useful shortcut when there is none.
  const ask = (() => {
    const question = step === "open" ? questions[0] : undefined;
    if (question?.kind === "customer") {
      return {
        text:
          question.options.length > 1 ? "Which one is it?" : `Is it ${question.options[0].name}?`,
        choices: [
          ...question.options.map((option) => ({
            label: question.options.length > 1 ? option.name : `Yes, ${option.name}`,
            run: () => {
              setCustomerId(option.id);
              answer();
            },
          })),
          {
            label: "Someone else",
            run: () => {
              answer();
              setPicking({ kind: "customer" });
            },
          },
        ],
      };
    }
    if (question?.kind === "product") {
      return {
        text: question.note ?? `Which one is “${question.said}”?`,
        choices: [
          ...question.options.map((option) => ({
            label: option.name,
            run: () => answer({ productId: option.productId, qty: question.qty }),
          })),
          { label: "Skip", run: () => answer() },
        ],
      };
    }
    if (question?.kind === "stock") {
      const { left, name, productId } = question;
      return {
        text: left > 0 ? `Only ${left} more of ${name} in stock.` : `No more ${name} in stock.`,
        choices: [
          ...(left > 0
            ? [{ label: `Add ${left}`, run: () => answer({ productId, qty: left }) }]
            : []),
          { label: left > 0 ? "Skip" : "OK", run: () => answer() },
        ],
      };
    }
    if (question?.kind === "short") {
      const { left, name, productId } = question;
      const settle = (next: BillLine[]) => {
        setFresh([]);
        setLines(next);
        answer();
      };
      return {
        text: left > 0 ? `Only ${left} left of ${name}.` : `${name} just sold out.`,
        choices: [
          ...(left > 0
            ? [
                {
                  label: `Change to ${left}`,
                  run: () =>
                    settle(
                      lines.map((line) =>
                        line.productId === productId ? { ...line, qty: left } : line,
                      ),
                    ),
                },
              ]
            : []),
          {
            label: "Take it off the bill",
            run: () => settle(lines.filter((line) => line.productId !== productId)),
          },
        ],
      };
    }
    if (question?.kind === "unknown") {
      return {
        text: `“${question.said}” is not a product or customer here.`,
        choices: [
          {
            label: "Find product",
            run: () => {
              answer();
              setPicking({ kind: "product", qty: 1, said: question.said });
            },
          },
          ...(customerId
            ? []
            : [
                {
                  label: "New customer",
                  run: () => {
                    answer();
                    setNewCustomer(question.said);
                  },
                },
              ]),
          { label: "Skip", run: () => answer() },
        ],
      };
    }
    if (step !== "open") return null;
    if (customer && lines.length === 0 && usual.length > 0) {
      return {
        text: `${customer.name.split(" ")[0]} usually buys`,
        choices: [
          ...(usual.length > 1
            ? [
                {
                  label: "All of these",
                  run: () => {
                    let next = lines;
                    for (const item of usual)
                      next = addProduct(next, item.productId, item.qty, products).lines;
                    print(lines, next);
                  },
                },
              ]
            : []),
          ...usual.map((item) => ({
            label: `${item.qty} ${item.name}`,
            run: () => print(lines, addProduct(lines, item.productId, item.qty, products).lines),
          })),
        ],
      };
    }
    if (!customer && lines.length > 0 && recentCustomers.length > 0) {
      return {
        text: "Who is buying?",
        choices: [
          ...recentCustomers.map(({ id, name }) => ({ label: name, run: () => setCustomerId(id) })),
          { label: "Someone else", run: () => setPicking({ kind: "customer" }) },
        ],
      };
    }
    return null;
  })();

  const finished = step === "unpaid" || step === "paying" || step === "paid";
  const message = problem ?? speech.problem ?? notice;
  const paymentLink =
    invoice && business && step !== "paid" ? paymentLinkFor(invoice, business) : "";

  const submit = (event: FormEvent) => {
    event.preventDefault();
    take(typed);
  };

  return (
    <DashboardLayout title="Billing" fill>
      <MotionConfig reducedMotion="user">
        <div className="flex h-full flex-col md:grid md:grid-cols-[minmax(0,36rem)_minmax(0,28rem)] md:justify-center md:gap-12 md:px-6">
          {/* The paper */}
          <div className="relative min-h-0 flex-1 md:order-2 md:h-full">
            <div
              aria-hidden
              className="absolute inset-x-3 top-1 z-0 mx-auto h-4 max-w-[24rem] rounded-full md:max-w-[27rem] bg-panel shadow-[inset_0_3px_4px_#000]"
            />
            <div
              ref={paperArea}
              className="absolute inset-x-0 bottom-0 top-3 overflow-y-auto overflow-x-hidden px-5 pb-6"
            >
              <AnimatePresence mode="popLayout">
                <Receipt
                  key={requestId}
                  state={finished ? "torn" : step === "saving" ? "saving" : "open"}
                  shopName={business?.storeName || shop?.name || "Your shop"}
                  shopDetail={business?.gstNumber ? `GSTIN ${business.gstNumber}` : undefined}
                  customer={invoice?.customer ?? customer?.name ?? null}
                  onPickCustomer={() => setPicking({ kind: "customer" })}
                  number={invoice?.id}
                  date={formatDate(new Date().toISOString())}
                  lines={lines}
                  fresh={fresh}
                  maxQty={(id) => products.find((product) => product.id === id)?.stock ?? 0}
                  onChangeLine={(id, change) => {
                    setFresh([]);
                    setLines((current) =>
                      current.map((line) =>
                        line.productId === id ? { ...line, ...change } : line,
                      ),
                    );
                  }}
                  onRemoveLine={(id) => {
                    setFresh([]);
                    setLines((current) => current.filter((line) => line.productId !== id));
                  }}
                  received={step === "paid"}
                >
                  {business?.gstNumber && lines.length > 0 && !finished && (
                    <p className="mt-1 text-sm text-paper-muted">Prices include GST</p>
                  )}
                  {finished && (
                    <div className="mt-3">
                      {step !== "paid" && (
                        <>
                          <div role="group" aria-label="How they are paying" className="flex">
                            {(["UPI", "Cash"] as const).map((option) => (
                              <button
                                key={option}
                                type="button"
                                aria-pressed={method === option}
                                onClick={() => setMethod(option)}
                                className={cn(
                                  "h-11 flex-1 border-2 border-paper-ink font-semibold",
                                  method === option ? "bg-paper-ink text-paper" : "text-paper-ink",
                                )}
                              >
                                {option}
                              </button>
                            ))}
                          </div>
                          {method === "UPI" &&
                            (paymentLink ? (
                              <div className="mt-2 text-center">
                                <PaymentQr link={paymentLink} className="mx-auto h-44 w-44" />
                                <p className="mt-1 text-sm text-paper-muted">
                                  Scan with any UPI app to pay{" "}
                                  {formatCurrency(invoice!.pendingAmount)}
                                </p>
                              </div>
                            ) : (
                              <p className="mt-3 text-sm text-paper-muted">
                                Add your UPI ID in Settings, under Business, to show a QR code here.
                              </p>
                            ))}
                        </>
                      )}
                      {step === "paid" && (
                        <p className="text-[15px]">
                          Received by {invoice?.paymentMethod || method},{" "}
                          {formatDate(invoice?.paidAt ?? new Date().toISOString())}
                        </p>
                      )}
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={sendOnWhatsApp}
                          className="h-11 border-2 border-paper-ink font-semibold"
                        >
                          WhatsApp
                        </button>
                        <button
                          type="button"
                          onClick={() => void savePdf()}
                          className="h-11 border-2 border-paper-ink font-semibold"
                        >
                          Save PDF
                        </button>
                      </div>
                      {business?.gstNumber && (
                        <p className="mt-2 text-sm text-paper-muted">Prices include GST</p>
                      )}
                    </div>
                  )}
                </Receipt>
              </AnimatePresence>
            </div>
          </div>

          {/* The panel: everything the thumb needs */}
          <div className="z-10 shrink-0 bg-background px-4 pb-3 pt-2 md:order-1 md:flex md:flex-col md:justify-center md:px-0 md:pb-16">
            {ask && (
              <div className="mb-2 md:mb-4">
                <p className="text-[15px] font-medium md:text-xl">{ask.text}</p>
                <div
                  className={cn(
                    "mt-1.5 flex gap-2 pb-1 md:flex-wrap",
                    questions.length > 0
                      ? "max-h-40 flex-wrap overflow-y-auto"
                      : "-mx-4 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:px-0",
                  )}
                >
                  {ask.choices.map((choice) => (
                    <button
                      key={choice.label}
                      type="button"
                      onClick={choice.run}
                      className="min-h-11 shrink-0 rounded-md border-2 border-foreground bg-card px-3 text-[15px] font-semibold active:bg-secondary"
                    >
                      {choice.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* While a customer is paying, small phones give this space to the QR code. */}
            <form
              onSubmit={submit}
              className={cn("relative", finished && step !== "paid" && "max-md:hidden")}
            >
              <input
                ref={slip}
                value={speech.listening ? speech.words : typed}
                readOnly={speech.listening}
                onChange={(event) => setTyped(event.target.value)}
                enterKeyHint="done"
                autoComplete="off"
                autoCapitalize="off"
                aria-label="Say or type the order"
                placeholder={
                  speech.listening
                    ? "Listening…"
                    : finished
                      ? "Next customer’s order"
                      : "Say or type the order"
                }
                className="h-14 w-full rounded-lg bg-panel pl-4 pr-20 text-lg text-panel-foreground placeholder:text-[#a9acb4] md:h-20 md:pl-6 md:text-2xl"
              />
              {speech.listening ? (
                <span
                  aria-hidden
                  className="absolute right-4 top-1/2 flex h-7 -translate-y-1/2 items-center gap-1 text-key"
                >
                  {[0, 0.3, 0.12, 0.42, 0.2, 0.36].map((delay, index) => (
                    <span
                      key={index}
                      className="h-full w-1 rounded-full bg-current motion-safe:animate-[hearing_0.7s_ease-in-out_infinite]"
                      style={{ animationDelay: `${delay}s` }}
                    />
                  ))}
                </span>
              ) : (
                typed.trim() && (
                  <button
                    type="submit"
                    className="absolute right-1.5 top-1/2 h-11 -translate-y-1/2 rounded-md px-4 text-lg font-bold text-key"
                  >
                    Add
                  </button>
                )
              )}
            </form>

            <p
              role="status"
              className={cn(
                "text-[15px] leading-snug md:text-lg",
                message && "pt-1.5",
                (problem || speech.problem) && "font-medium text-destructive",
              )}
            >
              {message}
            </p>
            {catalog === "failed" && (
              <p role="alert" className="pt-1.5 text-[15px] font-medium text-destructive">
                Your products and customers did not load.{" "}
                <button
                  type="button"
                  className="min-h-11 underline"
                  onClick={() => void loadCatalog()}
                >
                  Try again
                </button>
              </p>
            )}
            <p className="sr-only" aria-live="polite">
              {fresh.length > 0 &&
                `Added ${fresh.map((id) => lines.find((line) => line.productId === id)?.name).join(", ")}. Total ${formatCurrency(total)}.`}
              {step === "unpaid" && `Bill ${invoice?.id} saved.`}
              {step === "paid" && "Paid."}
            </p>

            <div className="mt-3.5 grid grid-cols-[5.5rem_minmax(0,1fr)] gap-3 md:mt-6 md:grid-cols-[8rem_minmax(0,1fr)]">
              <MachineKey
                tone={speech.listening ? "lit" : "panel"}
                className="h-[4.75rem] md:h-28"
                aria-label={speech.listening ? "Stop listening" : "Speak the order"}
                aria-pressed={speech.listening}
                disabled={step === "saving" || step === "paying"}
                onClick={speech.listening ? speech.stop : speech.start}
              >
                {speech.listening ? (
                  <Square className="h-7 w-7" fill="currentColor" />
                ) : (
                  <Mic className="h-8 w-8" />
                )}
              </MachineKey>
              {finished ? (
                <MachineKey
                  tone="go"
                  className="h-[4.75rem] md:h-28 lg:text-3xl"
                  disabled={step === "paying"}
                  onClick={step === "paid" ? startNext : () => void markPaid()}
                >
                  {step === "paid"
                    ? "Next customer"
                    : step === "paying"
                      ? "Saving…"
                      : "Mark as paid"}
                </MachineKey>
              ) : (
                <MachineKey
                  tone="go"
                  className="h-[4.75rem] md:h-28 lg:text-3xl"
                  disabled={step === "saving"}
                  onClick={() => void tear()}
                >
                  {step === "saving" ? "Saving…" : "Tear bill"}
                </MachineKey>
              )}
            </div>
            {step === "unpaid" && (
              <button
                type="button"
                onClick={startNext}
                className="mt-1 min-h-11 w-full text-[15px] font-medium underline underline-offset-4"
              >
                They will pay later. Next customer
              </button>
            )}
          </div>
        </div>

        {flights.map((flight) => (
          <motion.span
            key={flight.id}
            aria-hidden
            className="pointer-events-none fixed left-0 top-0 z-40 whitespace-nowrap rounded bg-panel px-2 py-1 text-[17px] font-semibold text-panel-foreground"
            initial={{ x: flight.from.left + 12, y: flight.from.top + 10, opacity: 0 }}
            animate={{
              x: flight.to.left + 32,
              y: flight.to.top + 6,
              opacity: [0, 1, 1, 0],
            }}
            transition={{
              delay: flight.order * 0.12,
              x: { type: "spring", stiffness: 420, damping: 36, delay: flight.order * 0.12 },
              y: { type: "spring", stiffness: 420, damping: 36, delay: flight.order * 0.12 },
              opacity: {
                duration: printDelay(0) + 0.06,
                times: [0, 0.1, 0.85, 1],
                delay: flight.order * 0.12,
              },
            }}
            onAnimationComplete={() =>
              setFlights((current) => current.filter((item) => item.id !== flight.id))
            }
          >
            {flight.text}
          </motion.span>
        ))}
      </MotionConfig>

      {picking && (
        <PickDialog
          open
          title={picking.kind === "customer" ? "Who is buying?" : "Which product?"}
          initialQuery=""
          options={
            picking.kind === "customer"
              ? customers.map(({ id, name, phone }) => ({ id, name, detail: phone }))
              : products.map(({ id, name, stock, price }) => ({
                  id,
                  name,
                  detail: stock > 0 ? `${formatCurrency(price)}, ${stock} left` : "Out of stock",
                  disabled: stock <= 0,
                }))
          }
          createLabel="Add a new customer"
          onCreate={
            picking.kind === "customer"
              ? (name) => {
                  setPicking(null);
                  setNewCustomer(name);
                }
              : undefined
          }
          onPick={(id) => {
            setPicking(null);
            if (picking.kind === "customer") setCustomerId(id);
            else answerWithProduct(id, picking.qty);
          }}
          onClose={() => setPicking(null)}
        />
      )}
      {newCustomer !== null && (
        <NewCustomerDialog
          name={newCustomer}
          onClose={() => setNewCustomer(null)}
          onSaved={(saved) => {
            setCustomers((current) => [saved, ...current]);
            setCustomerId(saved.id);
            setNewCustomer(null);
          }}
        />
      )}
    </DashboardLayout>
  );

  function answerWithProduct(productId: string, qty: number) {
    const result = addProduct(lines, productId, qty, products);
    print(lines, result.lines);
    if (result.question) setQuestions((current) => [result.question!, ...current]);
  }
}

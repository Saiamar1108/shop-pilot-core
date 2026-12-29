import { createFileRoute } from "@tanstack/react-router";
import { motion, useReducedMotion } from "framer-motion";
import { ChevronRight, CornerDownLeft, Loader2, Mic, Square } from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { BillLines, LINE_GAP } from "@/components/billing/BillLines";
import { PaymentPanel } from "@/components/billing/PaymentPanel";
import { ProductList } from "@/components/billing/ProductList";
import { DashboardLayout } from "@/components/DashboardLayout";
import { CustomerDialog } from "@/components/kit/CustomerDialog";
import { PickDialog } from "@/components/kit/PickDialog";
import { Ticker } from "@/components/kit/Ticker";
import { Button } from "@/components/ui/button";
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
import {
  downloadInvoicePDF,
  generateInvoiceWhatsAppMessage,
  openWhatsApp,
  paymentLinkFor,
} from "@/lib/invoice";
import { emitDataRefresh } from "@/lib/live-refresh";
import { notePayment, noteSale } from "@/lib/shop-changes";
import { cn } from "@/lib/utils";
import { parseVoiceInvoice } from "@/lib/voice-invoice";

export const Route = createFileRoute("/billing")({
  ssr: false, // the session lives in the browser, so the server cannot check it
  beforeLoad: requireAuth,
  // ?repeatInvoice=INV-2026-0001 opens the page with that order already filled in
  // ?customer=<id> starts a bill for that customer
  validateSearch: (
    search: Record<string, unknown>,
  ): { repeatInvoice?: string; customer?: string } => ({
    ...(typeof search.repeatInvoice === "string" && { repeatInvoice: search.repeatInvoice }),
    ...(typeof search.customer === "string" && { customer: search.customer }),
  }),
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
  const { repeatInvoice, customer: customerFor } = Route.useSearch();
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
  // Someone to bill once it is settled what happens to the unfinished bill.
  const [waitingFor, setWaitingFor] = useState<string | null>(null);
  const [picking, setPicking] = useState<Picking | null>(null);
  const [newCustomer, setNewCustomer] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string[]>([]);
  const [batch, setBatch] = useState(0);
  const [removed, setRemoved] = useState<BillLine | null>(null); // can be put back with Undo
  const [flights, setFlights] = useState<Flight[]>([]);

  const slip = useRef<HTMLInputElement>(null);
  const billArea = useRef<HTMLElement>(null);
  const tapped = useRef<HTMLElement | null>(null); // the product tile an item came from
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
    setCustomerId(null);
    setWaitingFor(null);
    setLines([]);
    setQuestions([]);
    setInvoice(null);
    setRemoved(null);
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
      else if (order.action === "generate_invoice" && step === "open") void create();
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

  /** Puts new lines on the bill and sends each name flying to its place. */
  const print = (before: BillLine[], after: BillLine[]) => {
    setRemoved(null);
    setLines(after);
    setFresh(
      after
        .filter((line) => before.find((old) => old.productId === line.productId)?.qty !== line.qty)
        .map((line) => line.productId),
    );
    setBatch((current) => current + 1);
  };

  useLayoutEffect(() => {
    const area = billArea.current;
    const from = (tapped.current ?? slip.current)?.getBoundingClientRect();
    const wasTapped = tapped.current !== null;
    tapped.current = null;
    if (!area || !from || fresh.length === 0) return;
    const lineFor = (productId: string) => area.querySelector(`[data-line="${productId}"]`);
    // Someone tapping through the products keeps their place in the list.
    if (!wasTapped) lineFor(fresh[fresh.length - 1])?.scrollIntoView({ block: "nearest" });
    if (still) return;
    const total = [...document.querySelectorAll("[data-total]")].find(
      (element) => element.getClientRects().length > 0,
    );
    setFlights(
      fresh.flatMap((productId, order) => {
        const line = lineFor(productId)?.getBoundingClientRect();
        const inView = line && line.top > 56 && line.bottom < window.innerHeight - 160;
        const to = inView ? line : total?.getBoundingClientRect();
        const name = lines.find((item) => item.productId === productId)?.name;
        return to && name
          ? [{ id: `${requestId}-${productId}-${Date.now()}`, text: name, from, to, order }]
          : [];
      }),
    );
    // only when a new order lands on the bill
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batch]);

  // "/" goes to the order box from anywhere, as in other web apps.
  useEffect(() => {
    const focusOrder = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.key !== "/" || target.closest("input, textarea, [role=dialog]")) return;
      event.preventDefault();
      slip.current?.focus();
    };
    window.addEventListener("keydown", focusOrder);
    return () => window.removeEventListener("keydown", focusOrder);
  }, []);

  // The bill and its payment share one scrolling area. Each starts at its top.
  const settled = step === "unpaid" || step === "paid";
  useLayoutEffect(() => {
    if (settled) billArea.current?.scrollIntoView({ block: "start" });
  }, [settled, step]);

  const speech = useSpeech(take);

  const create = async () => {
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
      noteSale({
        invoiceId: saved.id,
        amount: saved.total,
        stock: lines.flatMap((line) => {
          const before = products.find((product) => product.id === line.productId)?.stock;
          return before === undefined
            ? []
            : [{ productId: line.productId, name: line.name, before, after: before - line.qty }];
        }),
      });
      emitDataRefresh();
      void loadCatalog();
    } catch (error) {
      setStep("open");
      const shortage = stockShortage(error);
      if (shortage) setQuestions((current) => [{ kind: "short", ...shortage }, ...current]);
      else
        setProblem(
          noReply(error)
            ? "No reply from the server, so this bill may not be saved. Tap Create bill again. It will not be billed twice."
            : errorText(error, "This bill was not saved. Tap Create bill to try again."),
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
      notePayment(invoice.id, invoice.pendingAmount);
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

  useEffect(() => {
    if (!customerFor || catalog !== "ready") return;
    if (customers.some((item) => item.id === customerFor)) {
      const unfinished = lines.length > 0 && customerId !== null && customerId !== customerFor;
      if (unfinished) setWaitingFor(customerFor);
      else setCustomerId(customerFor);
    }
    void navigate({ search: {}, replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerFor, catalog]);

  const answer = (change?: { productId: string; qty: number }) => {
    setQuestions((current) => current.slice(1));
    if (!change) return;
    const result = addProduct(lines, change.productId, change.qty, products);
    print(lines, result.lines);
    if (result.question) setQuestions((current) => [result.question!, ...current]);
  };

  // One question at a time, and the most useful shortcut when there is none.
  const ask = (() => {
    const next = customers.find((item) => item.id === waitingFor);
    if (step === "open" && next && customer) {
      return {
        text: `The bill for ${customer.name} is not finished.`,
        choices: [
          { label: "Finish it first", run: () => setWaitingFor(null) },
          {
            label: `Discard it and bill ${next.name}`,
            run: () => {
              startNext();
              setCustomerId(next.id);
            },
          },
        ],
      };
    }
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

  const changeQty = (productId: string, qty: number) => {
    setFresh([]);
    if (qty > 0) {
      setLines((current) =>
        current.map((line) => (line.productId === productId ? { ...line, qty } : line)),
      );
      return;
    }
    setRemoved(lines.find((line) => line.productId === productId) ?? null);
    setLines((current) => current.filter((line) => line.productId !== productId));
  };

  const undoRemove = () => {
    if (removed) print(lines, [...lines, removed]);
  };

  const tapProduct = (product: Product, from: HTMLElement) => {
    if (step === "saving" || step === "paying") return;
    const continuing = step === "open";
    if (!continuing) startNext();
    const before = continuing ? lines : [];
    tapped.current = from;
    print(before, addProduct(before, product.id, 1, products).lines);
  };

  const finished = step === "unpaid" || step === "paying" || step === "paid";
  const message = problem ?? speech.problem ?? notice;
  const paymentLink =
    invoice && business && step !== "paid" ? paymentLinkFor(invoice, business) : "";

  const submit = (event: FormEvent) => {
    event.preventDefault();
    take(typed);
  };

  // What the words so far would add, shown while they are still being said or typed.
  const hearing = speech.listening ? speech.words : typed;
  const understood = useMemo(() => {
    const nothing = { text: "", productIds: [] as string[] };
    if (catalog !== "ready" || !hearing.trim()) return nothing;
    const order = parseVoiceInvoice(hearing, customers, products);
    if (order.action) return nothing;
    const name = customers.find((item) => item.id === order.customerId)?.name;
    return {
      text: [name, ...order.lines.map((line) => `${line.qty} ${line.productName}`)]
        .filter(Boolean)
        .join(", "),
      productIds: [
        ...order.lines.map((line) => line.productId),
        ...order.suggestions.flatMap((item) => item.candidates.map((other) => other.productId)),
      ],
    };
  }, [catalog, hearing, customers, products]);

  const itemCount = lines.reduce((count, line) => count + line.qty, 0);
  const action = (
    <>
      {!finished && (
        <div className="flex items-end justify-between gap-3">
          <div className="text-sm text-muted-foreground">
            {itemCount === 0 ? "Total" : itemCount === 1 ? "1 item" : `${itemCount} items`}
            {business?.gstNumber && <span className="max-md:hidden">, GST included</span>}
          </div>
          <span data-total className="figure text-2xl md:text-3xl">
            <Ticker text={formatCurrency(total)} settled />
          </span>
        </div>
      )}
      <Button
        variant="key"
        className="mt-2 h-12 w-full text-base font-semibold md:mt-3"
        disabled={step === "saving" || step === "paying"}
        onClick={step === "paid" ? startNext : () => void (finished ? markPaid() : create())}
      >
        {(step === "saving" || step === "paying") && (
          <Loader2 className="animate-spin" aria-hidden />
        )}
        {step === "saving" || step === "paying"
          ? "Saving…"
          : step === "paid"
            ? "Next customer"
            : finished
              ? "Mark as paid"
              : "Create bill"}
      </Button>
      {step === "unpaid" && (
        <Button variant="ghost" className="mt-1 h-11 w-full" onClick={startNext}>
          They will pay later
        </Button>
      )}
    </>
  );

  return (
    <DashboardLayout title="Billing" fill>
      {/* Phone: the bill, then the products, with the order box and total in thumb reach.
          Wider: products on the left, the bill on the right. */}
      <div className="flex h-full flex-col md:grid md:grid-cols-[minmax(0,1fr)_23rem] md:grid-rows-[auto_minmax(0,1fr)] xl:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="min-h-0 flex-1 overflow-y-auto md:contents">
          <section
            ref={billArea}
            aria-label={invoice ? `Bill ${invoice.id}` : "New bill"}
            className="md:col-start-2 md:row-span-2 md:row-start-1 md:flex md:min-h-0 md:flex-col md:border-l md:border-border"
          >
            <div className="px-4 md:min-h-0 md:flex-1 md:overflow-y-auto md:px-5">
              {finished && invoice ? (
                <PaymentPanel
                  key={invoice.id}
                  invoice={invoice}
                  lines={lines}
                  paid={step === "paid"}
                  method={method}
                  onMethod={setMethod}
                  link={paymentLink}
                  onWhatsApp={sendOnWhatsApp}
                  onPdf={() => void savePdf()}
                />
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setPicking({ kind: "customer" })}
                    className="-mx-4 flex min-h-14 w-[calc(100%+2rem)] items-center justify-between gap-3 border-b border-border px-4 text-left md:-mx-5 md:w-[calc(100%+2.5rem)] md:px-5 transition-colors hover:bg-muted"
                  >
                    <span className="min-w-0">
                      <span className="block text-sm text-muted-foreground">Customer</span>
                      <motion.span
                        key={customerId ?? "none"}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.18, ease: "easeOut" }}
                        className="block truncate font-semibold"
                      >
                        {customer?.name ?? "Choose a customer"}
                      </motion.span>
                    </span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
                  </button>
                  <BillLines
                    key={requestId}
                    lines={lines}
                    fresh={fresh}
                    batch={batch}
                    maxQty={(id) => products.find((product) => product.id === id)?.stock ?? 0}
                    onQty={changeQty}
                    onPrice={(id, price) => {
                      setFresh([]);
                      setLines((current) =>
                        current.map((line) => (line.productId === id ? { ...line, price } : line)),
                      );
                    }}
                  />
                  {lines.length === 0 && (
                    <p className="py-5 text-[15px] text-muted-foreground md:py-10 md:text-center">
                      Tap a product, or say the whole order:
                      <span className="block font-medium text-foreground">
                        “Rahul, two atta, one salt, five Maggi”
                      </span>
                    </p>
                  )}
                </>
              )}
            </div>
            <div className="hidden shrink-0 border-t border-border px-5 py-4 md:block">
              {action}
            </div>
          </section>

          <section
            aria-label="Products"
            className={cn(
              "px-4 pb-4 pt-3 md:col-start-1 md:row-start-2 md:min-h-0 md:overflow-y-auto md:px-6 md:pb-6",
              finished && "max-md:hidden",
            )}
          >
            <ProductList
              products={products}
              lines={finished ? [] : lines}
              query={typed}
              understood={understood.productIds}
              loading={catalog === "loading"}
              onAdd={tapProduct}
              onQty={changeQty}
            />
          </section>
        </div>

        <div className="shrink-0 border-t border-border bg-background px-4 pb-3 pt-2.5 md:col-start-1 md:row-start-1 md:border-t-0 md:px-6 md:pb-1 md:pt-5">
          {/* While a customer is paying, small phones give this space to the QR code. */}
          <form
            onSubmit={submit}
            className={cn("relative", finished && step !== "paid" && "max-md:hidden")}
          >
            <input
              ref={slip}
              value={hearing}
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
              className="h-12 w-full rounded-lg border border-input bg-card pl-3.5 pr-24 text-base transition-colors placeholder:text-muted-foreground focus-visible:border-foreground focus-visible:outline-1 focus-visible:outline-offset-0"
            />
            <div className="absolute inset-y-0 right-0.5 flex items-center">
              {!speech.listening && typed.trim() && (
                <button
                  type="submit"
                  aria-label="Add to the bill"
                  className="grid h-11 w-11 place-items-center rounded-md text-muted-foreground transition-transform hover:text-foreground active:scale-90"
                >
                  <CornerDownLeft className="h-5 w-5" aria-hidden />
                </button>
              )}
              {speech.listening && (
                <span aria-hidden className="mr-2 flex h-5 items-center gap-[3px] text-key">
                  {[0, 0.3, 0.12, 0.42, 0.2].map((delay, index) => (
                    <span
                      key={index}
                      className="h-full w-[3px] rounded-full bg-current motion-safe:animate-[hearing_0.7s_ease-in-out_infinite]"
                      style={{ animationDelay: `${delay}s` }}
                    />
                  ))}
                </span>
              )}
              <button
                type="button"
                aria-label={speech.listening ? "Stop listening" : "Speak the order"}
                aria-pressed={speech.listening}
                disabled={step === "saving" || step === "paying"}
                onClick={speech.listening ? speech.stop : speech.start}
                className={cn(
                  "grid h-11 w-11 place-items-center rounded-md transition-[background-color,color,transform] duration-100 active:scale-90",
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

          <p
            role="status"
            className={cn(
              "text-sm leading-snug",
              message && "pt-1.5",
              problem || speech.problem ? "font-medium text-destructive" : "text-muted-foreground",
            )}
          >
            {message}
          </p>
          {removed && step === "open" && !understood.text && (
            <p className="flex min-h-11 items-center gap-1 text-sm text-muted-foreground md:min-h-9">
              <span className="truncate">{removed.name} removed</span>
              <button
                type="button"
                onClick={undoRemove}
                className="min-h-11 shrink-0 px-2 font-semibold text-foreground underline underline-offset-4 md:min-h-9"
              >
                Undo
              </button>
            </p>
          )}
          {understood.text && (
            <p className="truncate pt-1.5 text-sm">
              <span className="text-muted-foreground">
                {speech.listening ? "Heard " : "Enter adds "}
              </span>
              {understood.text}
            </p>
          )}
          {catalog === "failed" && (
            <p role="alert" className="pt-1.5 text-sm font-medium text-destructive">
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

          {ask && !understood.text && (
            <motion.div
              key={ask.text}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              className={cn(
                "mt-2",
                (questions.length > 0 || waitingFor) &&
                  "rounded-lg bg-tint p-3 text-tint-foreground",
              )}
            >
              <p className="text-sm font-medium">{ask.text}</p>
              <div
                className={cn(
                  "mt-1.5 flex gap-2",
                  questions.length > 0 || waitingFor
                    ? "max-h-40 flex-wrap overflow-y-auto"
                    : "-mx-4 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0",
                )}
              >
                {ask.choices.map((choice) => (
                  <Button
                    key={choice.label}
                    variant="outline"
                    className="h-11 shrink-0 bg-card text-foreground md:h-9"
                    onClick={choice.run}
                  >
                    {choice.label}
                  </Button>
                ))}
              </div>
            </motion.div>
          )}

          <p className="sr-only" aria-live="polite">
            {fresh.length > 0 &&
              `Added ${fresh.map((id) => lines.find((line) => line.productId === id)?.name).join(", ")}. Total ${formatCurrency(total)}.`}
            {step === "unpaid" && `Bill ${invoice?.id} saved.`}
            {step === "paid" && "Paid."}
          </p>

          <div className={cn("md:hidden", !finished && "mt-2.5")}>{action}</div>
        </div>
      </div>

      {flights.map((flight) => (
        <motion.span
          key={flight.id}
          aria-hidden
          className="pointer-events-none fixed left-0 top-0 z-40 max-w-64 truncate rounded-md bg-primary px-2 py-1 text-sm font-medium text-primary-foreground"
          initial={{ x: flight.from.left + 12, y: flight.from.top + 10, opacity: 0 }}
          animate={{ x: flight.to.left + 14, y: flight.to.top + 8, opacity: [0, 1, 1, 0] }}
          transition={{
            type: "spring",
            stiffness: 420,
            damping: 38,
            delay: flight.order * LINE_GAP,
            opacity: { duration: 0.32, times: [0, 0.12, 0.8, 1], delay: flight.order * LINE_GAP },
          }}
          onAnimationComplete={() =>
            setFlights((current) => current.filter((item) => item.id !== flight.id))
          }
        >
          {flight.text}
        </motion.span>
      ))}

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
        <CustomerDialog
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

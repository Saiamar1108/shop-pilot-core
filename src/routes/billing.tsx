import { createFileRoute } from "@tanstack/react-router";
import { DashboardLayout } from "@/components/DashboardLayout";
import { CustomerSearchCombobox } from "@/components/billing/CustomerSearchCombobox";
import { PaymentStatusBadge } from "@/components/billing/PaymentStatusBadge";
import { ProductSearchCombobox } from "@/components/billing/ProductSearchCombobox";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import SendSmsModal from "@/components/ui/send-sms-modal";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { QuantityControl } from "@/components/dashboard/QuantityControl";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import {
  Plus,
  Trash2,
  Download,
  Send,
  UserPlus,
  Mic,
  RotateCcw,
  Loader2,
  UserRound,
  Barcode,
  Check,
} from "lucide-react";
import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { InvoiceActions } from "@/components/billing/InvoiceActions";
import {
  downloadInvoicePDF,
  generateInvoiceWhatsAppMessage,
  openWhatsApp,
} from "@/lib/invoice";
import {
  createCustomer,
  createInvoice,
  getCustomers,
  getInvoices,
  getProducts,
  getSettings,
  updateInvoicePayment,
  getProductByBarcode,
  type BusinessProfile,
  type Customer,
  type CustomerPayload,
  type Invoice,
  type Product,
} from "@/lib/api";
import { formatCurrency } from "@/lib/currency";
import { formatDate } from "@/lib/format-date";
import {
  formatVoiceParseSummary,
  isUnpaidInvoiceStatus,
  parseVoiceInvoice,
  type ParsedVoiceInvoice,
} from "@/lib/voice-invoice";
import { emitDataRefresh } from "@/lib/live-refresh";
import { requireAuth } from "@/lib/auth-guard";

export const Route = createFileRoute("/billing")({
  ssr: false, // the session lives in the browser, so the server cannot check it
  beforeLoad: requireAuth,
  // ?repeatInvoice=INV-2026-0001 opens the page with that order already filled in
  validateSearch: (search: Record<string, unknown>): { repeatInvoice?: string } =>
    typeof search.repeatInvoice === "string" ? { repeatInvoice: search.repeatInvoice } : {},
  head: () => ({ meta: [{ title: "Billing — ShopPilot AI" }] }),
  component: BillingPage,
});

type Line = { id: number; productId: string; product: string; qty: number; price: number };

const emptyLine = (): Line => ({ id: Date.now(), productId: "", product: "", qty: 1, price: 0 });
const moneyAmount = (value: number) => (Number.isFinite(value) ? Number(value.toFixed(2)) : 0);

function BillingPage() {
  const [customer, setCustomer] = useState("");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [lines, setLines] = useState<Line[]>([emptyLine()]);
  const [submitting, setSubmitting] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [invoiceCreated, setInvoiceCreated] = useState(false);
  const [customersLoading, setCustomersLoading] = useState(true);
  const [productsLoading, setProductsLoading] = useState(true);
  const [completedInvoice, setCompletedInvoice] = useState<Invoice | null>(null);
  const [showNextCustomer, setShowNextCustomer] = useState(false);
  const [customerInvoices, setCustomerInvoices] = useState<Invoice[]>([]);
  const [taxRate, setTaxRate] = useState(0.08);
  const [business, setBusiness] = useState<BusinessProfile | null>(null);
  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [customerDialogOpen, setCustomerDialogOpen] = useState(false);
  const [smsOpen, setSmsOpen] = useState(false);
  const [smsTarget, setSmsTarget] = useState<{ name?: string; phone?: string; invoice?: Invoice; business?: BusinessProfile } | null>(null);
  const [customerForm, setCustomerForm] = useState<CustomerPayload>({
    name: "",
    phone: "",
    email: "",
    address: "",
    gstNumber: "",
    notes: "",
  });
  const [customerFormError, setCustomerFormError] = useState<string | null>(null);
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceSupported, setVoiceSupported] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<string | null>(null);
  const [voiceParseResult, setVoiceParseResult] = useState<ParsedVoiceInvoice | null>(null);
  const [barcodeInput, setBarcodeInput] = useState("");
  const [scanningBarcode, setScanningBarcode] = useState(false);
  const [allInvoices, setAllInvoices] = useState<Invoice[]>([]);
  const [allInvoicesLoading, setAllInvoicesLoading] = useState(true);
  const recognitionRef = useRef<{ start: () => void; stop: () => void } | null>(null);
  const customersRef = useRef(customers);
  const productsRef = useRef(products);
  const voiceHandlersRef = useRef({
    applyVoice: (_transcript: string) => {},
    downloadPdf: () => {},
    sendInvoice: () => {},
    generateInvoice: () => {},
    markPaid: () => {},
    nextCustomer: () => {},
    clearInvoice: () => {},
  });

  useEffect(() => {
    customersRef.current = customers;
  }, [customers]);

  useEffect(() => {
    productsRef.current = products;
  }, [products]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        setCustomersLoading(true);
        setProductsLoading(true);
        const [customerData, productData, settings] = await Promise.all([
          getCustomers(),
          getProducts(),
          getSettings(),
        ]);
        if (!active) return;
        setCustomers(customerData);
        setProducts(productData);
        setTaxRate(Number.isFinite(Number(settings.taxRate)) ? Number(settings.taxRate) : 0);
        setBusiness(settings.business);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Unable to load billing data");
      } finally {
        if (active) {
          setCustomersLoading(false);
          setProductsLoading(false);
        }
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    type SpeechRecognitionCtor = new () => {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onstart: (() => void) | null;
      onresult: ((event: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
    };
    const win = window as Window & {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const SpeechRecognitionCtor = win.SpeechRecognition ?? win.webkitSpeechRecognition;
    if (!SpeechRecognitionCtor) return;

    const recognition = new SpeechRecognitionCtor();
    recognition.lang = "en-IN";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onstart = () => {
      setListening(true);
      setVoiceStatus("Listening…");
    };
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript?.trim() ?? "";
      voiceHandlersRef.current.applyVoice(transcript);
      setListening(false);
    };
    recognition.onerror = () => {
      setListening(false);
      setVoiceStatus("Voice recognition failed. Enter details manually.");
    };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    setVoiceSupported(true);
    return () => recognition.stop();
  }, []);

  useEffect(() => {
    if (!customer) {
      setCustomerInvoices([]);
      return;
    }
    let active = true;
    getInvoices({ customer })
      .then((data) => {
        if (active) setCustomerInvoices(data);
      })
      .catch(() => {
        if (active) setCustomerInvoices([]);
      });
    return () => {
      active = false;
    };
  }, [customer, completedInvoice?.id]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        setAllInvoicesLoading(true);
        const invoices = await getInvoices({});
        if (active) setAllInvoices(invoices);
      } catch (err) {
        if (active) setAllInvoices([]);
      } finally {
        if (active) setAllInvoicesLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [completedInvoice?.id]);

  const effectiveTaxRate = Number.isFinite(taxRate) ? taxRate : 0;
  const taxPercentLabel = `${Math.round(effectiveTaxRate * 100)}%`;
  const subtotal = useMemo(
    () => moneyAmount(lines.reduce((sum, line) => sum + line.qty * line.price, 0)),
    [lines],
  );
  const tax = useMemo(() => moneyAmount(subtotal * effectiveTaxRate), [subtotal, effectiveTaxRate]);
  const total = useMemo(() => moneyAmount(subtotal + tax), [subtotal, tax]);

  const selectedCustomer = useMemo(
    () => customers.find((item) => item.id === customer),
    [customers, customer],
  );
  const normalizedPhone = selectedCustomer?.phone?.replace(/\D/g, "") ?? "";
  const hasPhone = normalizedPhone.length >= 10;

  const storeName = business?.storeName ?? "ShopPilot AI";
  const storeAddress = business?.address ?? "";
  const storeGst = business?.gstNumber ?? "";

  const customerStats = useMemo(() => {
    if (!selectedCustomer) return null;
    const purchases = selectedCustomer.totalPurchases || customerInvoices.length;
    const billed = selectedCustomer.totalBilled;
    const spent = selectedCustomer.totalSpent;
    const pending = selectedCustomer.pendingAmount;
    const avg = purchases > 0 ? spent / purchases : 0;
    return { purchases, billed, spent, pending, avg };
  }, [selectedCustomer, customerInvoices.length]);

  const recentCustomerInvoices = useMemo(
    () => customerInvoices.slice(0, 5),
    [customerInvoices],
  );
  const stockIssues = useMemo(
    () =>
      lines
        .filter((line) => line.productId)
        .map((line) => {
          const product = products.find((item) => item.id === line.productId);
          if (!product) return null;
          const available = Math.max(0, product.stock);
          return line.qty > available
            ? { lineId: line.id, productName: product.name, requested: line.qty, available }
            : null;
        })
        .filter((issue): issue is { lineId: number; productName: string; requested: number; available: number } => Boolean(issue)),
    [lines, products],
  );
  const hasInvalidStock = stockIssues.length > 0;
  const payloadLines = useMemo(
    () =>
      lines
        .filter((line) => line.productId)
        .map((line) => ({
          product: line.productId,
          quantity: line.qty,
          unitPrice: moneyAmount(line.price),
        })),
    [lines],
  );

  // The memo shows the finished invoice until the next one is started.
  const finished = payloadLines.length === 0 ? completedInvoice : null;
  const paidAmount = finished?.paidAmount ?? 0;
  const remainingAmount = finished ? Math.max(0, finished.total - paidAmount) : total;
  const memoLines = finished
    ? finished.lineItems.map((item, index) => ({
        key: `${item.productId}-${index}`,
        name: item.productName,
        qty: item.quantity,
        price: item.unitPrice,
      }))
    : lines
        .filter((line) => line.product)
        .map((line) => ({
          key: String(line.id),
          name: line.product,
          qty: line.qty,
          price: line.price,
        }));
  const missing =
    !customer && payloadLines.length === 0
      ? "Choose a customer and add a product to continue."
      : !customer
        ? "Choose a customer to continue."
        : payloadLines.length === 0
          ? "Add a product to continue."
          : null;

  const refreshCatalog = async () => {
    setCustomersLoading(true);
    setProductsLoading(true);
    setAllInvoicesLoading(true);
    try {
      const [customerData, productData, invoices] = await Promise.all([getCustomers(), getProducts(), getInvoices({})]);
      setCustomers(customerData);
      setProducts(productData);
      setAllInvoices(invoices);
    } finally {
      setCustomersLoading(false);
      setProductsLoading(false);
      setAllInvoicesLoading(false);
    }
  };

  const resetForNextCustomer = () => {
    setCustomer("");
    setLines([emptyLine()]);
    setInvoiceCreated(false);
    setCompletedInvoice(null);
    setShowNextCustomer(false);
    setMessage(null);
    setError(null);
    setVoiceParseResult(null);
    setCustomerInvoices([]);
  };

  const clearInvoice = () => {
    setLines([emptyLine()]);
    setInvoiceCreated(false);
    setCompletedInvoice(null);
    setShowNextCustomer(false);
    setMessage(null);
    setError(null);
    setVoiceParseResult(null);
  };

  const finalizeInvoice = (created: Invoice) => {
    setCompletedInvoice(created);
    setInvoiceCreated(true);
    setShowNextCustomer(true);
    // Auto reset cart after invoice creation to prevent duplicate detection
    setLines([emptyLine()]);
  };

  const addLine = () => {
    setLines((current) => [...current, emptyLine()]);
    setInvoiceCreated(false);
  };

  const updateLine = (id: number, patch: Partial<Line>) => {
    setLines((current) => current.map((line) => (line.id === id ? { ...line, ...patch } : line)));
    setInvoiceCreated(false);
  };

  const removeLine = (id: number) => {
    setLines((current) => (current.length === 1 ? [emptyLine()] : current.filter((line) => line.id !== id)));
    setInvoiceCreated(false);
  };

  const selectProduct = (lineId: number, product: Product) => {
    updateLine(lineId, {
      productId: product.id,
      product: product.name,
      qty: Math.min(product.stock || 1, 1),
      price: product.price,
    });
  };

  const toggleVoice = () => {
    if (!voiceSupported || !recognitionRef.current) {
      toast.error("Voice input is not supported in this browser.");
      return;
    }
    if (listening) {
      recognitionRef.current.stop();
      return;
    }
    setVoiceStatus(null);
    recognitionRef.current.start();
  };

  const openCreateCustomer = (prefillName = "") => {
    setCustomerForm((current) => ({ ...current, name: prefillName || current.name }));
    setCustomerDialogOpen(true);
  };

  const openSendSms = () => {
    if (!customer) {
      // no customer selected in billing
      toast.error("Please select a customer.");
      return;
    }
    const sel = customers.find((c) => c.id === customer);
    if (!sel) {
      toast.error("Please select a customer.");
      return;
    }
    if (!sel.phone) {
      toast.error("Customer phone number is missing.");
      return;
    }
    setSmsTarget({ name: sel.name, phone: sel.phone, invoice: completedInvoice ?? undefined, business: business ?? undefined });
    setSmsOpen(true);
  };

  const saveInlineCustomer = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const phone = customerForm.phone.trim();
    if (!/^[6-9]\d{9}$/.test(phone)) {
      setCustomerFormError("Enter a valid 10-digit Indian mobile number.");
      return;
    }
    try {
      setSavingCustomer(true);
      setCustomerFormError(null);
      const saved = await createCustomer({
        name: customerForm.name.trim(),
        phone,
        email: customerForm.email.trim(),
        address: customerForm.address.trim(),
        gstNumber: customerForm.gstNumber?.trim() ?? "",
        notes: customerForm.notes?.trim() ?? "",
      });
      setCustomers((current) => [saved, ...current]);
      setCustomer(saved.id);
      setCustomerDialogOpen(false);
      setCustomerForm({ name: "", phone: "", email: "", address: "", gstNumber: "", notes: "" });
      toast.success("Customer added.");
    } catch (err) {
      setCustomerFormError(err instanceof Error ? err.message : "Unable to create customer");
    } finally {
      setSavingCustomer(false);
    }
  };

  const repeatOrder = (invoice: Invoice) => {
    if (!invoice.lineItems.length) {
      toast.error("This invoice has no line items to repeat.");
      return;
    }
    setLines(
      invoice.lineItems.map((item) => {
        const product = products.find((p) => p.id === item.productId || p.name === item.productName);
        return {
          id: Date.now() + Math.random(),
          productId: product?.id ?? item.productId,
          product: item.productName,
          qty: item.quantity,
          price: product?.price ?? item.unitPrice,
        };
      }),
    );
    setInvoiceCreated(false);
    setCompletedInvoice(null);
    setShowNextCustomer(false);
    toast.success("Previous order loaded into cart.");
  };

  const { repeatInvoice } = Route.useSearch();
  const navigate = Route.useNavigate();

  useEffect(() => {
    if (!repeatInvoice || productsLoading || allInvoicesLoading) return;
    const previous = allInvoices.find((invoice) => invoice.id === repeatInvoice);
    if (previous) {
      setCustomer(previous.customerId);
      repeatOrder(previous);
    } else {
      toast.error(`Invoice ${repeatInvoice} was not found.`);
    }
    void navigate({ search: {}, replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repeatInvoice, productsLoading, allInvoicesLoading]);

  const handleBarcodeSearch = async () => {
    if (!barcodeInput.trim()) return;
    
    try {
      setScanningBarcode(true);
      const response = await getProductByBarcode(barcodeInput.trim());
      
      if (response.found && response.data) {
        const product = response.data;
        // Check if product already in cart
        const existingLine = lines.find(line => line.productId === product.id);
        
        if (existingLine) {
          // Update quantity
          updateLine(existingLine.id, { qty: existingLine.qty + 1 });
          toast.success(`Added another ${product.name} to cart`);
        } else {
          // Add new line
          const newLine = emptyLine();
          newLine.productId = product.id;
          newLine.product = product.name;
          newLine.qty = 1;
          newLine.price = product.price;
          setLines([...lines, newLine]);
          toast.success(`Added ${product.name} to cart`);
        }
        
        setBarcodeInput("");
      } else {
        toast.error("Product not found with this barcode. Add it manually.");
      }
    } catch (err) {
      toast.error("Failed to search for product by barcode");
    } finally {
      setScanningBarcode(false);
    }
  };

  const handleBarcodeKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleBarcodeSearch();
    }
  };

  const getBusinessProfile = () =>
    business ?? {
      storeName: "ShopPilot AI",
      ownerName: "",
      gstNumber: "",
      phone: "",
      email: "",
      address: "",
      category: "",
      logoDataUrl: "",
      upiId: "",
    };

  const downloadInvoicePdfFor = async (invoice: Invoice) => {
    await downloadInvoicePDF({
      invoice,
      business: getBusinessProfile(),
      customerName: invoice.customer,
    });
  };

  const handleGenerateInvoice = async () => {
    if (!customer || payloadLines.length === 0) {
      setError("Select a customer and at least one product before creating an invoice.");
      return;
    }
    if (hasInvalidStock) {
      toast.error("Invoice has quantity above stock. Please adjust quantities.");
      return;
    }
    try {
      setSubmitting(true);
      setError(null);
      setMessage(null);
          const created = await createInvoice({
            customer,
            taxRate: effectiveTaxRate,
            lineItems: payloadLines,
          });
          finalizeInvoice(created);
          setMessage("Invoice created. Take payment or send it from the memo.");
          setShowSuccess(true);
          setTimeout(() => setShowSuccess(false), 1200);
          await refreshCatalog();
          emitDataRefresh();
    } catch (err) {
      setInvoiceCreated(false);
      const responseError =
        err && typeof err === "object" && "response" in err
          ? (err as { response?: { data?: { code?: string; available?: number; message?: string } } }).response?.data
          : undefined;
      if (responseError?.code === "INSUFFICIENT_STOCK") {
        const available = Number(responseError.available ?? 0);
        const text = `Only ${available} units available`;
        setError(text);
        toast.error(text);
      } else {
        setError(err instanceof Error ? err.message : "Unable to create invoice");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadPDF = () => {
    if (!invoiceCreated || !completedInvoice) return;
    void downloadInvoicePdfFor(completedInvoice).then(() => {
      setShowNextCustomer(true);
      toast.success("Invoice PDF downloaded");
    });
  };

  const handleSendInvoice = async () => {
    if (!selectedCustomer || !hasPhone || payloadLines.length === 0) {
      toast.error("Select a customer with phone and add products.");
      return;
    }
    try {
      setSubmitting(true);
      setError(null);
      const created = await createInvoice({
        customer,
        taxRate: effectiveTaxRate,
        lineItems: payloadLines,
        status: "sent",
      });
      finalizeInvoice(created);
      await downloadInvoicePdfFor(created);
      setMessage("Invoice created and opened in WhatsApp.");
      toast.success("Invoice sent successfully");
      await refreshCatalog();
      emitDataRefresh();

      const messageText = generateInvoiceWhatsAppMessage({
        invoice: created,
        business: getBusinessProfile(),
        customer: selectedCustomer,
      });
      openWhatsApp(selectedCustomer.phone, messageText);
    } catch (err) {
      const responseError =
        err && typeof err === "object" && "response" in err
          ? (err as { response?: { data?: { code?: string; available?: number; message?: string } } }).response?.data
          : undefined;
      if (responseError?.code === "INSUFFICIENT_STOCK") {
        toast.error(`Only ${Number(responseError.available ?? 0)} units available`);
      } else {
        setError(err instanceof Error ? err.message : "Unable to send invoice.");
        toast.error(err instanceof Error ? err.message : "Unable to send invoice.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkAsPaid = async (invoiceId?: string) => {
    const targetId = invoiceId ?? completedInvoice?.id;
    if (!targetId) return;
    try {
      setSubmitting(true);
      const updated = await updateInvoicePayment(targetId, {
        status: "paid",
        paymentMethod,
      });
      if (completedInvoice?.id === targetId) setCompletedInvoice(updated);
      setCustomerInvoices((current) =>
        current.map((invoice) => (invoice.id === targetId ? updated : invoice)),
      );
      setMessage("Invoice marked as paid.");
      toast.success("Payment recorded.");
      await refreshCatalog();
      if (customer) {
        const invoices = await getInvoices({ customer });
        setCustomerInvoices(invoices);
      }
      emitDataRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to update payment.");
    } finally {
      setSubmitting(false);
    }
  };

  const applyVoiceTranscript = (transcript: string) => {
    const parsed = parseVoiceInvoice(transcript, customersRef.current, productsRef.current);
    setVoiceParseResult(parsed);
    setVoiceStatus(`Heard: "${parsed.heard}"`);

    if (parsed.action) {
      switch (parsed.action) {
        case "download":
          if (!invoiceCreated) {
            toast.error("Create an invoice before downloading.");
            return;
          }
          handleDownloadPDF();
          toast.success("Downloading invoice PDF.");
          return;
        case "send":
          void handleSendInvoice();
          return;
        case "generate_invoice":
          if (!customer || payloadLines.length === 0) {
            toast.error("Select a customer and add products before generating.");
            return;
          }
          void handleGenerateInvoice();
          return;
        case "mark_paid":
          if (!completedInvoice) {
            toast.error("No invoice to mark as paid.");
            return;
          }
          void handleMarkAsPaid();
          return;
        case "next_customer":
          resetForNextCustomer();
          toast.success("Ready for next customer.");
          return;
        case "clear":
          clearInvoice();
          toast.success("Invoice cleared.");
          return;
      }
    }

    if (parsed.customerId) setCustomer(parsed.customerId);

    const addProductById = (productId: string, qty: number) => {
      const product = productsRef.current.find((item) => item.id === productId);
      if (!product) return;
      
      setLines((current) => {
        const next = current.filter((line) => line.productId);
        const available = Math.max(0, product.stock ?? 0);
        const safeQty = Math.max(1, Math.min(qty, available || 1));
        
        const existing = next.find((item) => item.productId === productId);
        if (existing) {
          existing.qty = Math.min(existing.qty + safeQty, available || existing.qty + safeQty);
        } else {
          next.push({
            id: Date.now() + Math.random(),
            productId: product.id,
            product: product.name,
            qty: safeQty,
            price: product.price,
          });
        }
        return next.length ? next : [emptyLine()];
      });
      setInvoiceCreated(false);
      setCompletedInvoice(null);
      toast.success(`Added ${product.name} from suggestion.`);
    };

    let processedAny = false;

    // 1. Process Auto-added lines (>90% confidence)
    if (parsed.lines && parsed.lines.length > 0) {
      processedAny = true;
      const adjustments: string[] = [];
      setLines((current) => {
        const next = current.filter((line) => line.productId);
        for (const line of parsed.lines) {
          const product = productsRef.current.find((item) => item.id === line.productId);
          const available = Math.max(0, product?.stock ?? 0);
          const safeQty = Math.max(1, Math.min(line.qty, available || 1));
          if (line.qty > safeQty) {
            adjustments.push(
              `${line.productName}: Requested ${line.qty}, only ${available} available. Adjusted automatically.`,
            );
          }
          const existing = next.find((item) => item.productId === line.productId);
          if (existing) {
            existing.qty = Math.min(existing.qty + safeQty, available || existing.qty + safeQty);
          } else {
            next.push({
              id: Date.now() + Math.random(),
              productId: line.productId,
              product: line.productName,
              qty: safeQty,
              price: line.price,
            });
          }
        }
        return next.length ? next : [emptyLine()];
      });
      setInvoiceCreated(false);
      setCompletedInvoice(null);
      toast.success(`Added ${parsed.lines.length} item(s) from voice.`);
      if (adjustments.length) {
        toast.warning(adjustments.join(" "));
      }
    }

    // 2. Process Suggestions (60% - 90% confidence)
    if (parsed.suggestions && parsed.suggestions.length > 0) {
      processedAny = true;
      for (const suggestion of parsed.suggestions) {
        const topCandidates = suggestion.candidates.slice(0, 3);
        topCandidates.forEach((candidate) => {
          toast(`Add: ${candidate.productName}?`, {
            description: `Heard: "${suggestion.originalSegment}" (${candidate.confidence}% match)`,
            action: {
              label: `Add ${suggestion.qty}x`,
              onClick: () => addProductById(candidate.productId, suggestion.qty),
            },
            duration: 10000,
          });
        });
      }
    }

    // 3. Process Clarifications (<60% confidence)
    if (parsed.clarifications && parsed.clarifications.length > 0) {
      processedAny = true;
      for (const segment of parsed.clarifications) {
        toast.error(`Could not match "${segment}". Please say the product name more clearly.`, {
          duration: 6000,
        });
      }
    }

    if (parsed.customerId && !parsed.lines.length && (!parsed.suggestions || !parsed.suggestions.length) && (!parsed.clarifications || !parsed.clarifications.length)) {
      toast.success(`Selected customer ${parsed.customerName ?? "match"}.`);
      return;
    }

    if (!processedAny && !parsed.customerId) {
      toast.error("Could not match voice input. Try again or add manually.");
    }
  };

  voiceHandlersRef.current = {
    applyVoice: applyVoiceTranscript,
    downloadPdf: handleDownloadPDF,
    sendInvoice: () => void handleSendInvoice(),
    generateInvoice: () => void handleGenerateInvoice(),
    markPaid: () => void handleMarkAsPaid(),
    nextCustomer: resetForNextCustomer,
    clearInvoice: clearInvoice,
  };

  const voiceSummary = voiceParseResult ? formatVoiceParseSummary(voiceParseResult) : null;

  return (
    <DashboardLayout title="Billing">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-8">
        <div className="glass-card min-w-0 rounded-xl p-4 md:p-6">
          <div className="mb-5 flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">New invoice</h2>
            <Button
              type="button"
              variant={listening ? "destructive" : "outline"}
              onClick={toggleVoice}
              disabled={!voiceSupported}
              title={voiceSupported ? undefined : "This browser does not support voice input"}
            >
              <Mic /> {listening ? "Stop listening" : "Speak the order"}
            </Button>
          </div>

          {voiceStatus && (
            <div className="mb-4 space-y-1 rounded-md bg-muted p-3 text-sm">
              <div>{voiceStatus}</div>
              {voiceSummary && (
                <>
                  <div>Customer: {voiceSummary.customer}</div>
                  <div>Items: {voiceSummary.items}</div>
                  <div>Action: {voiceSummary.action}</div>
                </>
              )}
            </div>
          )}

          <div className="space-y-5">
            <div>
              <div className="mb-2 flex items-center justify-between">
                <Label>Customer</Label>
                <Button type="button" variant="ghost" size="sm" onClick={() => openCreateCustomer()}>
                  <UserPlus /> Add customer
                </Button>
              </div>
              <CustomerSearchCombobox
                customers={customers}
                value={customer}
                onSelect={setCustomer}
                onCreateNew={openCreateCustomer}
                loading={customersLoading}
              />
            </div>

            {selectedCustomer && customerStats && (
              <div className="rounded-lg bg-muted p-4 text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <div>
                    {customerStats.purchases === 0
                      ? "First purchase"
                      : `${customerStats.purchases} ${customerStats.purchases === 1 ? "invoice" : "invoices"} so far, ${formatCurrency(customerStats.billed)} billed`}
                  </div>
                  {customerStats.pending > 0 && (
                    <div className="font-medium text-destructive">
                      Owes {formatCurrency(customerStats.pending)}
                    </div>
                  )}
                  {hasPhone && (
                    <Button type="button" variant="link" className="h-auto p-0" onClick={openSendSms}>
                      Send SMS
                    </Button>
                  )}
                </div>
                {recentCustomerInvoices.length > 0 && (
                  <details className="mt-3">
                    <summary className="cursor-pointer font-medium text-primary">
                      Previous invoices
                    </summary>
                    <div className="mt-2 divide-y divide-border">
                    {recentCustomerInvoices.map((invoice) => (
                      <div
                        key={invoice.id}
                        className="flex flex-wrap items-center gap-x-2 gap-y-1 py-2"
                      >
                        <div className="min-w-0 flex-1">
                          <div>{invoice.id}</div>
                          <div className="text-xs text-muted-foreground">
                            {formatDate(invoice.createdAt)}, {invoice.items}{" "}
                            {invoice.items === 1 ? "item" : "items"}
                          </div>
                        </div>
                        <PaymentStatusBadge status={invoice.status} />
                        <div className="font-semibold text-sm">{formatCurrency(invoice.amount)}</div>
                        <Button type="button" size="sm" variant="ghost" onClick={() => repeatOrder(invoice)}>
                          <RotateCcw className="h-3.5 w-3.5 mr-1" /> Repeat
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => void downloadInvoicePdfFor(invoice)}
                        >
                          <Download className="h-3.5 w-3.5 mr-1" /> PDF
                        </Button>
                        {isUnpaidInvoiceStatus(invoice.status) && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={submitting}
                            onClick={() => void handleMarkAsPaid(invoice.id)}
                          >
                            Mark Paid
                          </Button>
                        )}
                      </div>
                    ))}
                    </div>
                  </details>
                )}
              </div>
            )}

            <div>
              <div className="mb-2 flex items-center justify-between gap-3">
                <Label htmlFor="barcode">Products</Label>
                <div className="relative">
                  <Barcode className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="barcode"
                    placeholder="Scan barcode"
                    value={barcodeInput}
                    onChange={(e) => setBarcodeInput(e.target.value)}
                    onKeyPress={handleBarcodeKeyPress}
                    disabled={scanningBarcode}
                    className="w-40 pl-9 sm:w-52"
                  />
                </div>
              </div>
              <div className="space-y-3">
                {lines.map((line) => (
                  <div key={line.id} className="space-y-3 rounded-lg border border-border p-3 md:p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <Label className="text-xs text-muted-foreground mb-1.5 block">Product</Label>
                        <ProductSearchCombobox
                          products={products}
                          value={line.productId || line.product}
                          onSelect={(product) => selectProduct(line.id, product)}
                          loading={productsLoading}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => removeLine(line.id)}
                        className="mt-5 grid h-10 w-10 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-destructive"
                        aria-label={line.product ? `Remove ${line.product}` : "Remove this line"}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="flex flex-wrap items-end gap-4">
                      <div>
                        <Label className="text-xs text-muted-foreground mb-1.5 block">Quantity</Label>
                        <QuantityControl
                          value={line.qty}
                          max={Math.max(1, products.find((item) => item.id === line.productId)?.stock ?? Number.MAX_SAFE_INTEGER)}
                          onChange={(qty) => updateLine(line.id, { qty })}
                        />
                      </div>
                      <div className="flex-1 min-w-[120px]">
                        <Label className="text-xs text-muted-foreground mb-1.5 block">Unit price (₹)</Label>
                        <Input
                          type="number"
                          min={0}
                          step={0.01}
                          aria-label="Unit price"
                          value={line.price}
                          onChange={(e) =>
                            updateLine(line.id, { price: Number(e.target.value) || 0 })
                          }
                          className="bg-background"
                        />
                      </div>
                      <div className="text-right">
                        <Label className="text-xs text-muted-foreground mb-1.5 block">Amount</Label>
                        <div className="font-semibold font-display h-9 flex items-center">
                          {formatCurrency(line.qty * line.price)}
                        </div>
                      </div>
                    </div>
                    {line.productId && (() => {
                      const product = products.find((item) => item.id === line.productId);
                      if (!product) return null;
                      const available = Math.max(0, product.stock);
                      const atMax = line.qty >= available && available > 0;
                      return (
                        <p className={atMax ? "text-sm font-medium text-warning" : "text-sm text-muted-foreground"}>
                          {available === 0
                            ? "Out of stock"
                            : atMax
                              ? `That is all ${available} in stock`
                              : `${available} in stock`}
                        </p>
                      );
                    })()}
                  </div>
                ))}
              </div>
              <Button type="button" variant="outline" className="mt-3" onClick={addLine}>
                <Plus /> Add another product
              </Button>
            </div>

            {hasInvalidStock && (
              <div className="rounded-xl border border-warning/30 bg-warning/10 p-3 text-sm text-warning">
                One or more products have a quantity above what is in stock. Lower it to continue.
              </div>
            )}

            <div className="space-y-1.5 border-t border-border pt-4">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="font-medium">{formatCurrency(subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">GST ({taxPercentLabel})</span>
                <span className="font-medium">{formatCurrency(tax)}</span>
              </div>
              <div className="flex items-baseline justify-between pt-1">
                <span className="font-semibold">Total</span>
                <span className="figure text-2xl">{formatCurrency(total)}</span>
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive">
                {error}
              </div>
            )}
            {message && (
              <div className="rounded-xl border border-accent-brand/20 bg-accent-brand/5 p-3 text-sm text-accent-brand">
                {message}
              </div>
            )}

            <div>
              <Button
                size="lg"
                className="h-12 w-full text-base"
                onClick={handleGenerateInvoice}
                disabled={submitting || hasInvalidStock || !customer || payloadLines.length === 0}
                aria-describedby={missing ? "invoice-missing" : undefined}
              >
                {submitting ? (
                  <>
                    <Loader2 className="animate-spin" /> Creating invoice…
                  </>
                ) : showSuccess ? (
                  <>
                    <Check /> Invoice created
                  </>
                ) : (
                  "Create invoice"
                )}
              </Button>
              {missing && !finished && (
                <p id="invoice-missing" className="mt-2 text-center text-sm text-muted-foreground">
                  {missing}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="min-w-0">
          <div className="cash-memo mr-2 px-5 pb-6 pt-7 lg:sticky lg:top-24">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-xl font-semibold leading-tight">{storeName}</h2>
                {storeAddress && (
                  <p className="mt-1 text-sm text-muted-foreground">{storeAddress}</p>
                )}
                {storeGst && <p className="text-sm text-muted-foreground">GSTIN {storeGst}</p>}
              </div>
              {finished && <PaymentStatusBadge status={finished.status} />}
            </div>

            <dl className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 border-y border-foreground/70 py-2.5 text-sm">
              <dt className="text-muted-foreground">Invoice</dt>
              <dd className="text-right">{finished?.id ?? "Numbered when created"}</dd>
              <dt className="text-muted-foreground">Date</dt>
              <dd className="text-right">
                {formatDate(finished?.createdAt ?? new Date().toISOString())}
              </dd>
              <dt className="text-muted-foreground">Customer</dt>
              <dd className="truncate text-right font-medium">
                {finished?.customer ?? selectedCustomer?.name ?? "Not chosen yet"}
              </dd>
            </dl>

            <ul className="max-h-72 divide-y divide-border overflow-y-auto">
              {memoLines.length === 0 && (
                <li className="py-6 text-center text-sm text-muted-foreground">
                  Products you add will be listed here.
                </li>
              )}
              {memoLines.map((line) => (
                <li key={line.key} className="flex items-baseline justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <div className="truncate">{line.name}</div>
                    <div className="text-sm text-muted-foreground">
                      {line.qty} × {formatCurrency(line.price)}
                    </div>
                  </div>
                  <div className="shrink-0 font-medium">{formatCurrency(line.qty * line.price)}</div>
                </li>
              ))}
            </ul>

            <dl className="border-t border-foreground/70 pt-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">GST ({taxPercentLabel})</dt>
                <dd>{formatCurrency(finished?.tax ?? tax)}</dd>
              </div>
              {paidAmount > 0 && (
                <div className="mt-1 flex justify-between text-accent-brand">
                  <dt>Paid{finished?.paymentMethod ? ` by ${finished.paymentMethod}` : ""}</dt>
                  <dd>{formatCurrency(paidAmount)}</dd>
                </div>
              )}
              <div className="mt-1 flex items-baseline justify-between">
                <dt className="text-base font-medium">To pay</dt>
                <dd className="figure text-3xl">{formatCurrency(remainingAmount)}</dd>
              </div>
            </dl>

            {finished && isUnpaidInvoiceStatus(finished.status) && (
              <div className="mt-4 flex gap-2">
                <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                  <SelectTrigger className="w-28" aria-label="Payment method">
                    <SelectValue placeholder="Paid by" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Cash">Cash</SelectItem>
                    <SelectItem value="UPI">UPI</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  className="flex-1 bg-accent-brand text-accent-brand-foreground hover:bg-accent-brand/90"
                  onClick={() => void handleMarkAsPaid()}
                  disabled={submitting}
                >
                  <Check /> Mark as paid
                </Button>
              </div>
            )}

            {finished && business && (
              <div className="mt-4">
                <InvoiceActions invoice={finished} business={business} customer={selectedCustomer} />
              </div>
            )}

            {!finished && (
              <Button
                variant="outline"
                className="mt-4 w-full"
                onClick={handleSendInvoice}
                disabled={
                  !selectedCustomer ||
                  !hasPhone ||
                  payloadLines.length === 0 ||
                  hasInvalidStock ||
                  submitting
                }
              >
                <Send /> Create and send on WhatsApp
              </Button>
            )}

            {showNextCustomer && (
              <Button className="mt-3 w-full" variant="secondary" onClick={resetForNextCustomer}>
                <UserRound /> Next customer
              </Button>
            )}
          </div>
        </div>
      </div>

      <SendSmsModal
        open={smsOpen}
        onOpenChange={(v) => setSmsOpen(v)}
        customerName={smsTarget?.name ?? selectedCustomer?.name}
        customerPhone={smsTarget?.phone ?? selectedCustomer?.phone}
        invoice={smsTarget?.invoice ?? completedInvoice ?? undefined}
        business={smsTarget?.business ?? business ?? undefined}
        customer={selectedCustomer}
      />

      <Dialog open={customerDialogOpen} onOpenChange={setCustomerDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add New Customer</DialogTitle>
          </DialogHeader>
          <form className="space-y-4" onSubmit={saveInlineCustomer}>
            <div className="space-y-2">
              <Label>Name</Label>
              <Input
                value={customerForm.name}
                onChange={(e) => setCustomerForm((c) => ({ ...c, name: e.target.value }))}
                required
              />
            </div>
            <div className="space-y-2">
              <Label>Phone</Label>
              <Input
                value={customerForm.phone}
                onChange={(e) =>
                  setCustomerForm((c) => ({ ...c, phone: e.target.value.replace(/\D/g, "").slice(0, 10) }))
                }
                required
              />
            </div>
            <div className="space-y-2">
              <Label>Email</Label>
              <Input
                type="email"
                value={customerForm.email}
                onChange={(e) => setCustomerForm((c) => ({ ...c, email: e.target.value }))}
                required
              />
            </div>
            <div className="space-y-2">
              <Label>Address</Label>
              <Textarea
                value={customerForm.address ?? ""}
                onChange={(e) => setCustomerForm((c) => ({ ...c, address: e.target.value }))}
                rows={2}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-customer-gst">GST number</Label>
              <Input
                id="new-customer-gst"
                value={customerForm.gstNumber ?? ""}
                onChange={(e) => setCustomerForm((c) => ({ ...c, gstNumber: e.target.value.toUpperCase() }))}
              />
            </div>
            <div className="space-y-2">
              <Label>Notes</Label>
              <Textarea
                value={customerForm.notes ?? ""}
                onChange={(e) => setCustomerForm((c) => ({ ...c, notes: e.target.value }))}
                rows={2}
              />
            </div>
            {customerFormError && <div className="text-sm text-destructive">{customerFormError}</div>}
            <Button type="submit" className="w-full" disabled={savingCustomer}>
              {savingCustomer ? "Saving..." : "Save Customer"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}

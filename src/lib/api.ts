/* eslint-disable @typescript-eslint/no-explicit-any */
import axios, { type AxiosError, type InternalAxiosRequestConfig } from "axios";
import { getAccessToken, refreshAccessToken, setAccessToken } from "./auth-store";
import { resolveApiBaseUrl } from "./api-base-url";
import { cachedFetch, invalidateCache } from "./apiCache";

export type ApiResponse<T> = {
  success: boolean;
  data: T;
  message?: string;
  count?: number;
};

const apiBaseUrl = resolveApiBaseUrl();

type RetriableRequestConfig = InternalAxiosRequestConfig & { _retry?: boolean };

export const api = axios.create({
  baseURL: apiBaseUrl,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

api.interceptors.request.use((config) => {
  const token = getAccessToken();

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  } else {
    delete config.headers.Authorization;
  }

  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as RetriableRequestConfig | undefined;
    const url = originalRequest?.url || "";

    if (!originalRequest || error.response?.status !== 401) {
      return Promise.reject(error);
    }

    if (
      originalRequest._retry ||
      url.includes("/auth/login") ||
      url.includes("/auth/register") ||
      url.includes("/auth/refresh") ||
      url.includes("/auth/forgot-password") ||
      url.includes("/auth/reset-password")
    ) {
      if (url.includes("/auth/refresh")) setAccessToken(null);
      return Promise.reject(error);
    }

    if (!getAccessToken()) {
      setAccessToken(null);
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    const newToken = await refreshAccessToken(apiBaseUrl);
    if (!newToken) {
      setAccessToken(null);
      return Promise.reject(error);
    }

    originalRequest.headers.Authorization = `Bearer ${newToken}`;
    return api(originalRequest);
  },
);

function unwrap<T>(response: { data: ApiResponse<T> }) {
  return response.data.data;
}

function documentId(value: any) {
  return String(value?.id || value?._id || "");
}

function normalizeProduct(product: any): Product {
  return {
    ...product,
    id: documentId(product),
    sku: product?.sku || "",
    name: product?.name || "",
    category: product?.category || "General",
    stock: Number(product?.stock || 0),
    price: Number(product?.price || 0),
    costPrice: Number(product?.costPrice || 0),
    sold: Number(product?.sold || 0),
    barcode: product?.barcode || "",
    expiryDate: product?.expiryDate || null,
  };
}

function normalizeCustomer(customer: any): Customer {
  return {
    ...customer,
    id: documentId(customer),
    name: customer?.name || "",
    email: customer?.email || "",
    phone: customer?.phone || "",
    address: customer?.address || "",
    gstNumber: customer?.gstNumber || "",
    notes: customer?.notes || "",
    totalPurchases: Number(customer?.totalPurchases ?? customer?.orders ?? 0),
    totalSpent: Number(customer?.totalSpent ?? customer?.spent ?? 0),
    pendingAmount: Number(
      customer?.pendingAmount ?? customer?.due ?? customer?.pendingPayments ?? 0,
    ),
    orders: Number(customer?.orders ?? customer?.totalPurchases ?? 0),
    spent: Number(customer?.spent ?? customer?.totalSpent ?? 0),
    due: Number(customer?.due ?? customer?.pendingAmount ?? 0),
    pendingPayments: Number(customer?.pendingPayments ?? customer?.pendingAmount ?? 0),
    customerType: customer?.customerType || "New",
    status: customer?.status || "new",
    favoriteProduct: customer?.favoriteProduct || "N/A",
    lastPurchaseDate:
      customer?.lastPurchaseDate || customer?.lastOrder || customer?.createdAt || "",
    lastOrder: customer?.lastOrder || customer?.lastPurchaseDate || customer?.createdAt || "",
  };
}

function normalizeInvoice(invoice: any): Invoice {
  const customerObject = typeof invoice?.customer === "object" ? invoice.customer : null;
  const customerId = customerObject
    ? documentId(customerObject)
    : String(invoice?.customer || invoice?.customerId || "");
  const lineItems = (invoice?.lineItems || []).map((item: any) => {
    const quantity = Number(item?.quantity ?? 0);
    const unitPrice = Number(item?.unitPrice ?? item?.price ?? 0);
    return {
      ...item,
      productId: item?.productId || String(item?.product || ""),
      productName: item?.productName || item?.name || "",
      quantity: Number.isFinite(quantity) ? quantity : 0,
      unitPrice: Number.isFinite(unitPrice) ? unitPrice : 0,
      costPrice: Number(item?.costPrice ?? 0),
      sellingPrice: Number(item?.sellingPrice ?? unitPrice),
      lineTotal: Number(
        (Number.isFinite(quantity) ? quantity : 0) * (Number.isFinite(unitPrice) ? unitPrice : 0),
      ),
    };
  });
  const calculatedSubtotal = Number(
    lineItems.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0).toFixed(2),
  );
  const subtotal = calculatedSubtotal;
  const taxRateValue = Number(invoice?.taxRate ?? 0);
  const taxRate = Number.isFinite(taxRateValue) ? taxRateValue : 0;
  const storedTax = Number(invoice?.tax);
  const tax = storedTax > 0 ? storedTax : Number((subtotal * taxRate).toFixed(2));
  const calculatedTotal = Number((subtotal + tax).toFixed(2));
  const total = calculatedTotal;
  const paidAmountValue = Number(invoice?.paidAmount ?? 0);
  const paidAmount = Number.isFinite(paidAmountValue) ? paidAmountValue : 0;
  const storedPending = Number(invoice?.pendingAmount);
  const calculatedPending = Math.max(0, total - paidAmount);
  const pendingAmount =
    invoice?.status === "paid"
      ? 0
      : invoice?.status === "partial" && Number.isFinite(storedPending) && storedPending > 0
        ? storedPending
        : calculatedPending;

  return {
    ...invoice,
    id: invoice?.invoiceNumber || documentId(invoice),
    _id: documentId(invoice),
    invoiceNumber: invoice?.invoiceNumber || documentId(invoice),
    customerId,
    customer: invoice?.customerName || customerObject?.name || customerId,
    customerName: invoice?.customerName || customerObject?.name || "",
    amount: total,
    total,
    subtotal,
    tax,
    taxRate,
    paidAmount,
    pendingAmount,
    status: invoice?.status || "pending",
    items: Array.isArray(invoice?.lineItems)
      ? invoice.lineItems.length
      : Number(invoice?.items || 0),
    lineItems,
    paymentHistory: invoice?.paymentHistory || [],
    createdAt: invoice?.createdAt || "",
    dueDate: invoice?.dueDate || null,
  };
}

function normalizeNotification(item: any): NotificationItem {
  return {
    ...item,
    id: documentId(item),
    message: item?.message || "",
    read: Boolean(item?.read),
    createdAt: item?.createdAt || "",
  };
}

export type Product = {
  id: string;
  sku: string;
  name: string;
  category: string;
  stock: number;
  price: number;
  costPrice?: number;
  sold?: number;
  barcode?: string;
  expiryDate?: string | null;
  defaultSupplier?: string | { id: string; supplierName: string } | null;
  minStock?: number;
  targetStock?: number;
  purchaseHistory?: Array<{
    supplier: string;
    supplierName: string;
    price: number;
    quantity: number;
    purchaseDate: string;
  }>;
  [key: string]: any;
};

export type Customer = {
  id: string;
  name: string;
  email: string;
  phone: string;
  address?: string;
  gstNumber?: string;
  notes?: string;
  totalPurchases: number;
  totalSpent: number;
  pendingAmount: number;
  orders: number;
  spent: number;
  due: number;
  pendingPayments: number;
  customerType: string;
  status: string;
  favoriteProduct?: string;
  lastPurchaseDate?: string;
  lastOrder?: string;
  [key: string]: any;
};

export type CustomerPayload = {
  name: string;
  phone: string;
  email: string;
  address?: string;
  gstNumber?: string;
  notes?: string;
};

export type InvoiceLineItem = {
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  costPrice?: number;
  sellingPrice?: number;
  lineTotal: number;
  [key: string]: any;
};

export type Invoice = {
  id: string;
  _id?: string;
  invoiceNumber?: string;
  customerId: string;
  customer: string;
  customerName?: string;
  amount: number;
  total: number;
  subtotal: number;
  tax: number;
  taxRate: number;
  paidAmount: number;
  pendingAmount: number;
  status: "paid" | "pending" | "partial" | "overdue" | "sent";
  items: number;
  lineItems: InvoiceLineItem[];
  paymentHistory?: any[];
  createdAt: string;
  dueDate?: string | null;
  [key: string]: any;
};

export type BusinessProfile = {
  storeName: string;
  ownerName?: string;
  gstNumber?: string;
  phone: string;
  email?: string;
  address?: string;
  category?: string;
  logoDataUrl?: string;
  upiId?: string;
};

export type FinancialSummary = {
  totalBilled: number;
  collectedRevenue: number;
  pendingRevenue: number;
  [key: string]: any;
};

export type NotificationItem = {
  id: string;
  message: string;
  read: boolean;
  createdAt: string;
  [key: string]: any;
};

export type AnalyticsRangePreset = "all" | "today" | "last7" | "last30" | "thismonth" | "custom";

export type ProductAnalyticsRow = {
  id?: string;
  name: string;
  category?: string;
  units: number;
  revenue: number;
  profit: number;
};

export type AnalyticsSummary = {
  dateRange?: { startDate?: string; endDate?: string; label?: string };
  totalSales: number;
  totalBilled: number;
  revenueReceived: number;
  pendingRevenue: number;
  collectionEfficiency: number;
  profit: number;
  totalRevenue?: number;
  totalCost?: number;
  profitMargin?: number;
  todayProfit?: number;
  weeklyProfit?: number;
  monthlyProfit?: number;
  highestProfitProduct?: string;
  topProfitableProduct?: string;
  highestProfitInvoice?: string;
  hasHistoricalInvoices?: boolean;
  totalOrders: number;
  activeCustomers: number;
  avgOrderValue: number;
  pendingInvoicesCount: number;
  repeatCustomerRate: number;
  growthRate: number;
  topCategory: string;
  predictionAccuracy: number | null;
  lowStockThreshold: number;
  monthlyRevenue: Array<{ month: string; revenue: number }>;
  monthlyPendingRevenue: Array<{ month: string; revenue: number }>;
  monthlyTotalBilled: Array<{ month: string; revenue: number }>;
  monthlyGrowth: Array<{ month: string; growth: number }>;
  monthlyProfitTrends: Array<{ month: string; collected: number; pending: number; profit: number }>;
  demandPredictions: Array<{ title: string; forecast: string; confidence: string; detail: string }>;
  smartPredictions: Array<{ title: string; forecast: string; confidence: string; detail: string }>;
  topProducts: Array<{
    id: string;
    name: string;
    sku?: string;
    sold: number;
    revenue: number;
    category?: string;
  }>;
  lowStockItems: Array<{
    id: string;
    name: string;
    sku?: string;
    stock: number;
    category?: string;
  }>;
  topCustomers: Array<{ id: string; name: string; totalSpent: number; pendingAmount: number }>;
  productAnalytics: {
    byCategory: ProductAnalyticsRow[];
    byProduct: ProductAnalyticsRow[];
    mostProfitable: ProductAnalyticsRow[];
    lowPerforming: ProductAnalyticsRow[];
  };
  customerIntelligence: Record<string, any[]>;
  invoiceAging: Array<{ label: string; amount: number; count: number }>;
  activityFeed: any[];
  recommendations: string[];
};

// A restocking suggestion, not a saved order: see PurchaseOrder below.
export type PurchaseOrderSuggestion = {
  items: Array<{
    productName: string;
    sku: string;
    category: string;
    currentStock: number;
    recommendedQuantity: number;
    estimatedCost: number;
    confidence: number;
    urgency: string;
    explanation: string;
  }>;
  totalEstimatedCost: number;
  generatedAt?: string;
  [key: string]: any;
};

export type AiChatHistoryEntry = {
  role: "user" | "assistant";
  text: string;
};

export const EMPTY_ANALYTICS: AnalyticsSummary = {
  totalSales: 0,
  totalBilled: 0,
  revenueReceived: 0,
  pendingRevenue: 0,
  collectionEfficiency: 0,
  profit: 0,
  totalRevenue: 0,
  totalCost: 0,
  profitMargin: 0,
  todayProfit: 0,
  weeklyProfit: 0,
  monthlyProfit: 0,
  highestProfitProduct: "—",
  topProfitableProduct: "—",
  highestProfitInvoice: "—",
  hasHistoricalInvoices: false,
  totalOrders: 0,
  activeCustomers: 0,
  avgOrderValue: 0,
  pendingInvoicesCount: 0,
  repeatCustomerRate: 0,
  growthRate: 0,
  topCategory: "-",
  predictionAccuracy: null,
  lowStockThreshold: 0,
  monthlyRevenue: [],
  monthlyPendingRevenue: [],
  monthlyTotalBilled: [],
  monthlyGrowth: [],
  monthlyProfitTrends: [],
  demandPredictions: [],
  smartPredictions: [],
  topProducts: [],
  lowStockItems: [],
  topCustomers: [],
  productAnalytics: {
    byCategory: [],
    byProduct: [],
    mostProfitable: [],
    lowPerforming: [],
  },
  customerIntelligence: {
    topPaying: [],
    mostPending: [],
    mostFrequent: [],
    avgOrderValueByCustomer: [],
  },
  invoiceAging: [],
  activityFeed: [],
  recommendations: [],
};

export async function getNotifications() {
  return cachedFetch("notifications", async () => {
    const data = unwrap(
      await api.get<ApiResponse<{ notifications: any[]; unreadCount: number }>>("/notifications"),
    );
    return {
      notifications: (data.notifications || []).map(normalizeNotification),
      unreadCount: data.unreadCount || 0,
    };
  });
}

export async function markNotificationRead(id: string) {
  const response = await api.put<ApiResponse<any>>(`/notifications/${id}/read`);
  invalidateCache("notifications");
  return normalizeNotification(unwrap(response));
}

export async function clearNotifications() {
  const response = await api.put<ApiResponse<{ cleared: boolean }>>("/notifications/read-all");
  invalidateCache("notifications");
  return unwrap(response);
}

export async function getProducts(params?: Record<string, any>) {
  return cachedFetch("products", async () => {
    const data = unwrap(await api.get<ApiResponse<any[]>>("/products", { params }));
    return (data || []).map(normalizeProduct);
  }, params);
}

export async function createProduct(payload: Partial<Product>) {
  const response = await api.post<ApiResponse<any>>("/products", payload);
  invalidateCache("products");
  invalidateCache("analytics");
  return normalizeProduct(unwrap(response));
}

export async function updateProduct(id: string, payload: Partial<Product>) {
  const response = await api.put<ApiResponse<any>>(`/products/${id}`, payload);
  invalidateCache("products");
  invalidateCache("analytics");
  return normalizeProduct(unwrap(response));
}

export async function deleteProduct(id: string) {
  const response = await api.delete<ApiResponse<any>>(`/products/${id}`);
  invalidateCache("products");
  invalidateCache("analytics");
  return normalizeProduct(unwrap(response));
}

export async function getCustomers(params?: Record<string, any>) {
  return cachedFetch("customers", async () => {
    const data = unwrap(await api.get<ApiResponse<any[]>>("/customers", { params }));
    return (data || []).map(normalizeCustomer);
  }, params);
}

export async function createCustomer(payload: CustomerPayload) {
  const response = await api.post<ApiResponse<any>>("/customers", payload);
  invalidateCache("customers");
  return normalizeCustomer(unwrap(response));
}

export async function updateCustomer(id: string, payload: CustomerPayload) {
  const response = await api.put<ApiResponse<any>>(`/customers/${id}`, payload);
  invalidateCache("customers");
  return normalizeCustomer(unwrap(response));
}

export async function getInvoices(params?: Record<string, any>) {
  return cachedFetch("invoices", async () => {
    const data = unwrap(await api.get<ApiResponse<any[]>>("/invoices", { params }));
    return (data || []).map(normalizeInvoice);
  }, params);
}

export async function getInvoiceSummary(params?: Record<string, any>) {
  return cachedFetch("invoices", async () => {
    const response = await api.get<ApiResponse<FinancialSummary>>("/invoices/summary", { params });
    return unwrap(response);
  }, { ...params, _summary: true });
}

// Long enough for slow 3G, short enough that nobody stands waiting for a dead line.
const SAVE_TIMEOUT = 20000;

/** Puts the demo shop back to its starting state. Refused for any other shop. */
export async function resetDemoShop() {
  await api.post("/demo/reset", undefined, { timeout: 60000 });
}

export async function createInvoice(payload: {
  customer: string;
  lineItems: Array<{ product: string; quantity: number; unitPrice?: number }>;
  status?: Invoice["status"];
  taxRate?: number;
  dueDate?: string;
  /** The same id on a retry returns the first bill instead of making a second. */
  requestId?: string;
}) {
  const response = await api.post<ApiResponse<any>>("/invoices", payload, { timeout: SAVE_TIMEOUT });
  invalidateCache("invoices");
  invalidateCache("products");
  invalidateCache("analytics");
  invalidateCache("customers");
  return normalizeInvoice(unwrap(response));
}

export async function updateInvoicePayment(
  id: string,
  payload: { status: Invoice["status"]; paidAmount?: number; paymentMethod?: string },
) {
  const response = await api.put<ApiResponse<any>>(`/invoices/${id}/payment`, payload, {
    timeout: SAVE_TIMEOUT,
  });
  invalidateCache("invoices");
  invalidateCache("analytics");
  invalidateCache("customers");
  return normalizeInvoice(unwrap(response));
}

export async function addInvoicePayment(
  id: string,
  payload: { amount: number; paymentMethod?: string; note?: string },
) {
  const current = (await getInvoices()).find((invoice) => invoice.id === id || invoice._id === id);
  const paidAmount = Number(current?.paidAmount || 0) + Number(payload.amount || 0);
  return updateInvoicePayment(id, {
    status: paidAmount >= Number(current?.total || 0) ? "paid" : "partial",
    paidAmount,
    paymentMethod: payload.paymentMethod,
  });
}

export async function getSettings() {
  return cachedFetch("settings", async () => {
    const response = await api.get<
      ApiResponse<{
        profile: any;
        business: any;
        branding: any;
        notifications: any;
        preferences: any;
        aiSettings: any;
        taxRate?: number;
        lowStockThreshold?: number;
      }>
    >("/settings");
    return unwrap(response);
  });
}

export async function updateProfileSettings(payload: { profile: any }) {
  const response = await api.put<ApiResponse<{ profile: any }>>(
    "/settings/profile",
    payload,
  );
  invalidateCache("settings");
  return unwrap(response);
}

export async function updateBusinessSettings(payload: { business: any }) {
  const response = await api.put<ApiResponse<{ business: any }>>(
    "/settings/business",
    payload,
  );
  invalidateCache("settings");
  invalidateCache("analytics");
  return unwrap(response);
}

export async function updateBrandingSettings(payload: { branding: any }) {
  const response = await api.put<ApiResponse<{ branding: any }>>(
    "/settings/branding",
    payload,
  );
  invalidateCache("settings");
  return unwrap(response);
}

export async function updateNotificationSettings(payload: { notifications: any }) {
  const response = await api.put<ApiResponse<{ notifications: any }>>(
    "/settings/notifications",
    payload,
  );
  invalidateCache("settings");
  return unwrap(response);
}

export async function updatePreferenceSettings(payload: { preferences: any }) {
  const response = await api.put<ApiResponse<{ preferences: any }>>(
    "/settings/preferences",
    payload,
  );
  invalidateCache("settings");
  return unwrap(response);
}

export async function updateAiSettings(payload: { aiSettings: any }) {
  const response = await api.put<ApiResponse<{ aiSettings: any }>>(
    "/settings/ai",
    payload,
  );
  return unwrap(response);
}

export async function changePassword(payload: { currentPassword: string; newPassword: string }) {
  const response = await api.post<ApiResponse<{ message: string }>>(
    "/auth/change-password",
    payload,
  );
  return response.data;
}

export async function getAnalytics(params?: Record<string, any>) {
  return cachedFetch("analytics", async () => {
    const response = await api.get<ApiResponse<AnalyticsSummary>>("/analytics", { params });
    return { ...EMPTY_ANALYTICS, ...unwrap(response) };
  }, params);
}

export async function getInventoryInsights() {
  return cachedFetch("analytics", async () => {
    const response = await api.get<ApiResponse<any>>("/inventory-intelligence/insights");
    return unwrap(response);
  }, { _insights: true });
}

export async function getPurchaseOrder() {
  return cachedFetch("purchaseOrders", async () => {
    const response = await api.get<ApiResponse<PurchaseOrderSuggestion>>(
      "/inventory-intelligence/purchase-order",
    );
    return unwrap(response);
  }, { _purchaseOrder: true });
}

export async function getProductByBarcode(barcode: string) {
  const response = await api.get<{
    success: boolean;
    found: boolean;
    data?: any;
    message?: string;
  }>(`/inventory-intelligence/barcode/${encodeURIComponent(barcode)}`);
  return {
    ...response.data,
    data: response.data.data ? normalizeProduct(response.data.data) : undefined,
  };
}

export async function postAiChat(message: string, history: AiChatHistoryEntry[] = []) {
  const response = await api.post<ApiResponse<{ reply: string; message: string; context?: any }>>(
    "/ai/chat",
    {
      message,
      history,
    },
  );
  return unwrap(response);
}

export type Supplier = {
  id: string;
  _id?: string;
  supplierName: string;
  contactPerson?: string;
  mobileNumber: string;
  whatsAppNumber?: string;
  alternateNumber?: string;
  email?: string;
  gstNumber?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  notes?: string;
  isActive: boolean;
  preferredSupplier: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export type PurchaseOrderLineItem = {
  product: string;
  productName: string;
  sku?: string;
  quantity: number;
  unit?: string;
  purchasePrice: number;
  receivedQuantity: number;
  expectedDeliveryDate?: string;
  remarks?: string;
  batchNumber?: string;
  expiryDate?: string;
};

export type PurchaseOrder = {
  id: string;
  _id?: string;
  purchaseOrderNumber: string;
  supplier: string | Supplier;
  supplierName: string;
  items: PurchaseOrderLineItem[];
  status: "Draft" | "Sent" | "Confirmed" | "Partially Received" | "Received" | "Cancelled";
  totalAmount: number;
  notes?: string;
  expectedDeliveryDate?: string;
  receivedDate?: string;
  invoiceNumber?: string;
  sentAt?: string;
  sentBy?: string;
  whatsAppSentCount?: number;
  emailSentCount?: number;
  lastContactedAt?: string;
  createdAt?: string;
  updatedAt?: string;
};

export type LowStockRecommendation = {
  product: {
    id: string;
    name: string;
    sku: string;
    category: string;
    stock: number;
    minStock: number;
    targetStock: number;
    costPrice: number;
    price: number;
  };
  suggestedSupplier: {
    id: string;
    supplierName: string;
  } | null;
  suggestionSource: "default" | "previous" | "none";
  recommendedQuantity: number;
  lastPurchasePrice: number | null;
  purchasePrice: number;
};

// Supplier APIs
export async function getSuppliers(params?: Record<string, any>) {
  return cachedFetch("suppliers", async () => {
    const response = await api.get<ApiResponse<Supplier[]>>("/suppliers", { params });
    return unwrap(response);
  }, params);
}

export async function createSupplier(payload: Omit<Supplier, "id">) {
  const response = await api.post<ApiResponse<Supplier>>("/suppliers", payload);
  invalidateCache("suppliers");
  return unwrap(response);
}

export async function updateSupplier(id: string, payload: Partial<Supplier>) {
  const response = await api.put<ApiResponse<Supplier>>(`/suppliers/${id}`, payload);
  invalidateCache("suppliers");
  return unwrap(response);
}

export async function deleteSupplier(id: string) {
  const response = await api.delete<ApiResponse<{ message: string }>>(`/suppliers/${id}`);
  invalidateCache("suppliers");
  return response.data;
}

export async function getSupplierHistory(id: string) {
  const response = await api.get<ApiResponse<{ supplier: Supplier; stats: any; orders: PurchaseOrder[] }>>(`/suppliers/${id}/history`);
  return unwrap(response);
}

// Purchase Order APIs
export async function getPurchaseOrders(params?: Record<string, any>) {
  return cachedFetch("purchaseOrders", async () => {
    const response = await api.get<ApiResponse<PurchaseOrder[]>>("/purchase-orders", { params });
    return unwrap(response);
  }, params);
}

export async function getPurchaseOrderById(id: string) {
  const response = await api.get<ApiResponse<PurchaseOrder>>(`/purchase-orders/${id}`);
  return unwrap(response);
}

export async function createPurchaseOrders(payload: { items: any[]; notes?: string; expectedDeliveryDate?: string }) {
  const response = await api.post<ApiResponse<PurchaseOrder[]>>("/purchase-orders", payload, {
    timeout: SAVE_TIMEOUT,
  });
  invalidateCache("purchaseOrders");
  invalidateCache("analytics");
  return unwrap(response);
}

export async function updatePurchaseOrder(id: string, payload: Partial<PurchaseOrder>) {
  const response = await api.put<ApiResponse<PurchaseOrder>>(`/purchase-orders/${id}`, payload);
  invalidateCache("purchaseOrders");
  return unwrap(response);
}

export async function receiveGoods(id: string, payload: { receivedItems: any[]; receivedDate?: string; invoiceNumber?: string }) {
  const response = await api.post<ApiResponse<PurchaseOrder>>(`/purchase-orders/${id}/receive`, payload);
  invalidateCache("purchaseOrders");
  invalidateCache("products");
  invalidateCache("analytics");
  return unwrap(response);
}

export async function getLowStockAssistant() {
  const response = await api.get<ApiResponse<LowStockRecommendation[]>>("/purchase-orders/low-stock-assistant");
  return unwrap(response);
}

export async function markPurchaseOrderSent(id: string, payload: { channel: "whatsapp" | "email"; sentBy?: string }) {
  const response = await api.post<ApiResponse<PurchaseOrder>>(`/purchase-orders/${id}/mark-sent`, payload);
  invalidateCache("purchaseOrders");
  return unwrap(response);
}

export async function emailPurchaseOrder(id: string) {
  const response = await api.post<{ success: boolean; message: string }>(`/purchase-orders/${id}/email`);
  return response.data;
}

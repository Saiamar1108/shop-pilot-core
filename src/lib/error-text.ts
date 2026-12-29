import { isAxiosError } from "axios";

/** What went wrong, in words the shopkeeper can act on. */
export function errorText(error: unknown, fallback: string) {
  if (isAxiosError(error)) {
    const message = error.response?.data?.message;
    if (typeof message === "string" && message && error.response!.status < 500) return message;
  }
  return fallback;
}

/** Set when the server refused a bill because a product ran out in the meantime. */
export function stockShortage(error: unknown) {
  const data = isAxiosError(error) ? error.response?.data : null;
  if (data?.code !== "INSUFFICIENT_STOCK" || !data.productId) return null;
  return {
    productId: String(data.productId),
    name: String(data.productName ?? "This product"),
    left: Math.max(0, Number(data.available) || 0),
  };
}

/** True when nothing came back, so the server may or may not have done the work. */
export const noReply = (error: unknown) => isAxiosError(error) && !error.response;

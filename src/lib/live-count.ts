import { resolveApiBaseUrl } from "@/lib/api-base-url";

export type LiveCount = { shops: number };

/** The real total, or null. A number the server did not give is never shown. */
export async function readLiveCount(): Promise<LiveCount | null> {
  try {
    const response = await fetch(`${resolveApiBaseUrl()}/stats`);
    if (!response.ok) return null;
    const { data } = await response.json();
    return Number.isInteger(data?.shops) ? { shops: data.shops } : null;
  } catch {
    return null;
  }
}

export const shopsText = (shops: number) => (shops === 1 ? "shop has joined" : "shops have joined");

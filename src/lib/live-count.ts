import { resolveApiBaseUrl } from "@/lib/api-base-url";

export type LiveCount = { shops: number; activeNow: number };

/** The real totals, or null. A number the server did not give is never shown. */
export async function readLiveCount(): Promise<LiveCount | null> {
  try {
    const response = await fetch(`${resolveApiBaseUrl()}/stats`);
    if (!response.ok) return null;
    const { data } = await response.json();
    if (!Number.isInteger(data?.shops) || !Number.isInteger(data?.activeNow)) return null;
    return { shops: data.shops, activeNow: data.activeNow };
  } catch {
    return null;
  }
}

export const shopsText = (shops: number) => (shops === 1 ? "shop has joined" : "shops have joined");

export const activeText = (people: number) =>
  `${people} ${people === 1 ? "person" : "people"} used it in the last 20 minutes`;

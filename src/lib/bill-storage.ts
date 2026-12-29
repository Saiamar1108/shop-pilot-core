import type { BillLine } from "@/lib/bill";

const KEY = "sp_bill_draft";

export type BillDraft = { requestId: string; customerId: string | null; lines: BillLine[] };

/** Keeps an unfinished bill on this device. Tied to a shop, so another login never sees it. */
export function saveDraft(shopId: string, draft: BillDraft) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ shopId, ...draft }));
  } catch {
    // storage is full or switched off: billing still works, only without the backup
  }
}

export function loadDraft(shopId: string): BillDraft | null {
  try {
    const draft = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return draft?.shopId === shopId && draft.requestId && Array.isArray(draft.lines) ? draft : null;
  } catch {
    return null;
  }
}

export const clearDraft = () => localStorage.removeItem(KEY);

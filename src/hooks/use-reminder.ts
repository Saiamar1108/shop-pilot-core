import { useState } from "react";
import type { BusinessProfile } from "@/lib/api";
import type { Debt } from "@/lib/day-book";
import { debtReminder, openWhatsApp } from "@/lib/invoice";
import { noteReminder, remindedToday } from "@/lib/reminders";

/** Opens WhatsApp with everything a customer owes, and remembers it for the day. */
export function useReminder() {
  const [reminded, setReminded] = useState(remindedToday);
  const [notice, setNotice] = useState<string | null>(null);

  const remind = (debt: Debt, phone: string, business: BusinessProfile) => {
    try {
      openWhatsApp(phone, debtReminder(debt, business));
      noteReminder(debt.customerId);
      setReminded(remindedToday());
      setNotice(
        `WhatsApp is open with a message for ${debt.customer.split(" ")[0]}. Press send there.`,
      );
    } catch {
      setNotice(`${debt.customer} has no mobile number saved. Edit the customer to add it.`);
    }
  };

  return { reminded, notice, setNotice, remind };
}

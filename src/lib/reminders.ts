const KEY = "sp_reminded";
const today = () => new Date().toDateString();

function read(): { day: string; ids: string[] } {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (saved?.day === today() && Array.isArray(saved.ids)) return saved;
  } catch {
    // unreadable: start again
  }
  return { day: today(), ids: [] };
}

/** Who a reminder was opened for today, so the Overview suggests something else next. */
export const remindedToday = () => new Set(read().ids);

export function noteReminder(customerId: string) {
  const { day, ids } = read();
  try {
    localStorage.setItem(KEY, JSON.stringify({ day, ids: [...ids, customerId] }));
  } catch {
    // only a convenience
  }
}

export const forgetReminders = () => localStorage.removeItem(KEY);

import { formatCurrency } from "@/lib/currency";

// Shared look for every chart, so the same series has the same colour everywhere.
export const chartColor = {
  collected: "var(--chart-collected)",
  pending: "var(--chart-pending)",
  profit: "var(--chart-profit)",
};

export const chartGrid = { vertical: false, stroke: "var(--color-border)" };

export const chartAxis = {
  stroke: "var(--color-muted-foreground)",
  fontSize: 12,
  tickLine: false,
  axisLine: false,
};

// ₹950, ₹12k, ₹1.5L: the short forms Indian shopkeepers already use.
export function shortMoney(value: number) {
  const amount = Number(value) || 0;
  if (Math.abs(amount) >= 100000) return `₹${Number((amount / 100000).toFixed(1))}L`;
  if (Math.abs(amount) >= 1000) return `₹${Number((amount / 1000).toFixed(1))}k`;
  return `₹${Math.round(amount)}`;
}

export const chartMoneyAxis = { ...chartAxis, tickFormatter: shortMoney, width: 52 };

export const chartBar = {
  maxBarSize: 24,
  radius: [4, 4, 0, 0] as [number, number, number, number],
};

export const chartBarHorizontal = {
  maxBarSize: 16,
  radius: [0, 4, 4, 0] as [number, number, number, number],
};

export const chartLegend = { iconType: "circle" as const, iconSize: 8 };

export const chartTooltip = {
  cursor: { fill: "var(--color-muted)", stroke: "var(--color-border)" },
  formatter: (value: number, name: string) => [formatCurrency(value), name] as [string, string],
  contentStyle: {
    borderRadius: 6,
    border: "1px solid var(--color-border)",
    background: "var(--color-popover)",
    color: "var(--color-popover-foreground)",
    fontSize: 13,
  },
  itemStyle: { color: "var(--color-popover-foreground)" },
};

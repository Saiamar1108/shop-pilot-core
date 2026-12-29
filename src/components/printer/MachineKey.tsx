import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";

const tones = {
  go: {
    "--key-face": "var(--key)",
    "--key-side": "var(--key-edge)",
    "--key-ink": "var(--key-foreground)",
  },
  panel: {
    "--key-face": "var(--panel)",
    "--key-side": "var(--panel-edge)",
    "--key-ink": "var(--panel-foreground)",
  },
  lit: {
    "--key-face": "var(--panel-foreground)",
    "--key-side": "var(--panel-edge)",
    "--key-ink": "var(--panel)",
  },
};

export function MachineKey({
  tone,
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone: keyof typeof tones; children: ReactNode }) {
  return (
    <button
      type="button"
      {...props}
      className={cn("machine-key text-[1.35rem] font-bold", className)}
      style={tones[tone] as CSSProperties}
    >
      <span>{children}</span>
    </button>
  );
}

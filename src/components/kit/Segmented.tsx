import { motion } from "framer-motion";
import { useId } from "react";
import { cn } from "@/lib/utils";

/** A choice between a few options, with a thumb that slides to the chosen one. */
export function Segmented<Value extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  label: string;
  options: ReadonlyArray<{ value: Value; label: string }>;
  value: Value;
  onChange: (value: Value) => void;
  className?: string;
}) {
  const id = useId();

  return (
    <div
      role="group"
      aria-label={label}
      className={cn("flex rounded-lg bg-secondary p-1", className)}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            "relative min-h-11 flex-1 rounded-md px-3 text-sm font-medium transition-colors pointer-fine:min-h-9",
            value === option.value
              ? "text-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {value === option.value && (
            <motion.span
              layoutId={id}
              className="absolute inset-0 rounded-md bg-card dark:bg-input shadow-[0_1px_2px_rgb(0_0_0/0.12)]"
              transition={{ type: "spring", stiffness: 520, damping: 40 }}
            />
          )}
          <span className="relative">{option.label}</span>
        </button>
      ))}
    </div>
  );
}

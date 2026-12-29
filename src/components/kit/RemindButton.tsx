import { motion } from "framer-motion";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** "Opened" and not "Sent": only the shopkeeper can press send in WhatsApp. */
export function RemindButton({
  name,
  done,
  onClick,
  className,
}: {
  name: string;
  done: boolean;
  onClick: () => void;
  className?: string;
}) {
  return (
    <Button
      variant="outline"
      className={cn("h-11 w-[6.5rem] pointer-fine:h-9", className)}
      aria-label={done ? `Remind ${name} again` : `Remind ${name}`}
      onClick={onClick}
    >
      {done ? (
        <motion.span
          initial={{ opacity: 0, scale: 0.7 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ type: "spring", stiffness: 480, damping: 42 }}
          className="flex items-center gap-1.5"
        >
          <Check aria-hidden /> Opened
        </motion.span>
      ) : (
        "Remind"
      )}
    </Button>
  );
}

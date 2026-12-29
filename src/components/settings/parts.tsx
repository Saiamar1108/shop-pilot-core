import { AnimatePresence, motion } from "framer-motion";
import { Check, Loader2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { errorText } from "@/lib/error-text";

const SAVED_FOR_MS = 2500;

/** Saves something and says what really happened. */
export function useSave() {
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [problem, setProblem] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const save = async (work: () => Promise<unknown>, failed = "Not saved. Try again.") => {
    clearTimeout(timer.current);
    setState("saving");
    setProblem(null);
    try {
      await work();
      setState("saved");
      timer.current = setTimeout(() => setState("idle"), SAVED_FOR_MS);
      return true;
    } catch (error) {
      setState("idle");
      setProblem(errorText(error, failed));
      return false;
    }
  };
  return { state, problem, setProblem, save };
}

export function SaveButton({
  state,
  problem,
  changed,
  label = "Save changes",
}: {
  state: "idle" | "saving" | "saved";
  problem: string | null;
  changed: boolean;
  label?: string;
}) {
  return (
    <div>
      {problem && (
        <p role="alert" className="mb-3 text-sm font-medium text-destructive">
          {problem}
        </p>
      )}
      <div className="flex items-center gap-3">
        <Button type="submit" className="h-11 px-6" disabled={!changed || state === "saving"}>
          {state === "saving" && <Loader2 className="animate-spin" aria-hidden />}
          {state === "saving" ? "Saving…" : label}
        </Button>
        <Saved show={state === "saved"} />
      </div>
    </div>
  );
}

export const Saved = ({ show }: { show: boolean }) => (
  <span role="status">
    <AnimatePresence>
      {show && (
        <motion.span
          initial={{ opacity: 0, x: -6 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: "easeOut" }}
          className="flex items-center gap-1.5 text-sm font-medium"
        >
          <Check className="h-4 w-4" aria-hidden /> Saved
        </motion.span>
      )}
    </AnimatePresence>
  </span>
);

export const Section = ({
  title,
  about,
  children,
}: {
  title: string;
  about?: string;
  children?: ReactNode;
}) => (
  <section aria-label={title} className="glass-card rounded-xl p-4 md:p-6">
    <h2 className="text-lg font-semibold">{title}</h2>
    {about && <p className="mt-1 text-sm text-muted-foreground">{about}</p>}
    {children && <div className="mt-5">{children}</div>}
  </section>
);

export const selectStyle =
  "h-11 w-full rounded-md border border-input bg-card px-3 text-base md:text-sm";

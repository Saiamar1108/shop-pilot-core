import { useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { fitImage } from "@/lib/fit-image";
import { cn } from "@/lib/utils";

const PIXELS = 320;

export function PhotoField({
  label,
  value,
  onChange,
  placeholder,
  round = false,
}: {
  label: string;
  value: string;
  onChange: (image: string) => void;
  placeholder: ReactNode;
  round?: boolean;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const read = async (file: File | undefined) => {
    if (!file) return;
    setProblem(null);
    try {
      onChange(await fitImage(file, PIXELS));
    } catch {
      setProblem("That file is not a picture this browser can open. Try a JPG or PNG.");
    }
  };

  return (
    <div>
      <div className="flex items-center gap-4">
        <span
          className={cn(
            "grid h-16 w-16 shrink-0 place-items-center overflow-hidden border border-border bg-secondary text-xl font-semibold",
            round ? "rounded-full" : "rounded-lg",
          )}
        >
          {value ? <img src={value} alt="" className="h-full w-full object-cover" /> : placeholder}
        </span>
        <input
          ref={picker}
          type="file"
          accept="image/*"
          className="hidden"
          aria-label={label}
          onChange={(event) => {
            void read(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-11"
            onClick={() => picker.current?.click()}
          >
            {value ? "Change" : "Add"} {label.toLowerCase()}
          </Button>
          {value && (
            <Button type="button" variant="ghost" className="h-11" onClick={() => onChange("")}>
              Remove
            </Button>
          )}
        </div>
      </div>
      {problem && (
        <p role="alert" className="mt-2 text-sm font-medium text-destructive">
          {problem}
        </p>
      )}
    </div>
  );
}

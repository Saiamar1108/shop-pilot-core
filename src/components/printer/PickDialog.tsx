import { useMemo, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

export type PickOption = { id: string; name: string; detail?: string; disabled?: boolean };

/** A plain searchable list, for when saying or typing the order did not settle it. */
export function PickDialog({
  open,
  title,
  options,
  initialQuery = "",
  createLabel,
  onCreate,
  onPick,
  onClose,
}: {
  open: boolean;
  title: string;
  options: PickOption[];
  initialQuery?: string;
  createLabel?: string;
  onCreate?: (query: string) => void;
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState(initialQuery);
  const found = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return options
      .filter((option) =>
        words.every((word) => `${option.name} ${option.detail ?? ""}`.toLowerCase().includes(word)),
      )
      .slice(0, 50);
  }, [options, query]);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        className="flex max-h-[85dvh] flex-col gap-3 p-4 sm:max-w-md"
        aria-describedby={undefined}
      >
        <DialogHeader>
          <DialogTitle className="text-left text-xl">{title}</DialogTitle>
        </DialogHeader>
        <Input
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search"
          aria-label={title}
          className="h-12 text-lg md:text-lg"
        />
        <ul className="-mx-2 min-h-0 flex-1 overflow-y-auto">
          {found.map((option) => (
            <li key={option.id}>
              <button
                type="button"
                disabled={option.disabled}
                onClick={() => onPick(option.id)}
                className="flex min-h-12 w-full items-center justify-between gap-3 rounded-md px-2 py-1.5 text-left text-[17px] hover:bg-secondary disabled:text-muted-foreground"
              >
                <span className="min-w-0 truncate">{option.name}</span>
                <span className="shrink-0 text-sm text-muted-foreground">{option.detail}</span>
              </button>
            </li>
          ))}
          {found.length === 0 && (
            <li className="px-2 py-4 text-muted-foreground">Nothing matches “{query}”.</li>
          )}
        </ul>
        {onCreate && (
          <button
            type="button"
            onClick={() => onCreate(query.trim())}
            className="min-h-12 rounded-md border-2 border-foreground px-4 text-left font-semibold"
          >
            {createLabel} {query.trim() && `“${query.trim()}”`}
          </button>
        )}
      </DialogContent>
    </Dialog>
  );
}

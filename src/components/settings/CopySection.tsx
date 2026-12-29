import { Download, Loader2 } from "lucide-react";
import { useState } from "react";
import { Section } from "@/components/settings/parts";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format-date";

const LAST = "sp_last_copy";
const FILES = [
  {
    path: "complete",
    name: "Everything",
    about: "Bills, products, customers, suppliers and settings in one ZIP file.",
    file: "shop-copy.zip",
    type: "application/zip",
  },
  {
    path: "csvs",
    name: "Spreadsheets",
    about: "The same lists as CSV files, to open in Excel or Google Sheets.",
    file: "shop-lists.zip",
    type: "application/zip",
  },
  {
    path: "report",
    name: "Business report",
    about: "A PDF summary to print or send to your accountant.",
    file: "business-report.pdf",
    type: "application/pdf",
  },
] as const;

export function CopySection() {
  const [making, setMaking] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [last, setLast] = useState(() => localStorage.getItem(LAST));

  const download = async (file: (typeof FILES)[number]) => {
    setMaking(file.path);
    setProblem(null);
    try {
      const response = await api.get(`/settings/backup/${file.path}`, { responseType: "blob" });
      const url = URL.createObjectURL(new Blob([response.data], { type: file.type }));
      const link = document.createElement("a");
      link.href = url;
      link.download = file.file;
      link.click();
      URL.revokeObjectURL(url);
      const now = new Date().toISOString();
      localStorage.setItem(LAST, now);
      setLast(now);
    } catch {
      setProblem(`${file.name} could not be made. Check the connection and try again.`);
    } finally {
      setMaking(null);
    }
  };

  return (
    <Section
      title="Copies of your data"
      about={
        last ? `You last took a copy on ${formatDate(last)}.` : "You have not taken a copy yet."
      }
    >
      <ul>
        {FILES.map((file) => (
          <li
            key={file.path}
            className="flex flex-wrap items-center justify-between gap-3 border-t border-border py-4 first:border-t-0 first:pt-0"
          >
            <div className="min-w-0 flex-1 basis-52">
              <p className="font-medium">{file.name}</p>
              <p className="text-sm text-muted-foreground">{file.about}</p>
            </div>
            <Button
              variant="outline"
              className="h-11 w-36"
              aria-label={`Download ${file.name}`}
              disabled={making !== null}
              onClick={() => void download(file)}
            >
              {making === file.path ? (
                <Loader2 className="animate-spin" aria-hidden />
              ) : (
                <Download aria-hidden />
              )}
              {making === file.path ? "Making it…" : "Download"}
            </Button>
          </li>
        ))}
      </ul>
      {problem && (
        <p role="alert" className="mt-2 text-sm font-medium text-destructive">
          {problem}
        </p>
      )}
    </Section>
  );
}

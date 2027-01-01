import { CornerDownLeft, Mic, Square } from "lucide-react";
import type { Ref } from "react";
import type { SpeechLanguage } from "@/hooks/use-speech";
import { cn } from "@/lib/utils";

/** One place to say or type an order, on the Billing page and on the landing page. */
export function OrderBox({
  ref,
  value,
  listening,
  placeholder = "Say or type the order",
  busy = false,
  language,
  onLanguage,
  onType,
  onSubmit,
  onListen,
  onStop,
}: {
  ref?: Ref<HTMLInputElement>;
  value: string;
  listening: boolean;
  placeholder?: string;
  busy?: boolean;
  language: SpeechLanguage;
  onLanguage: (language: SpeechLanguage) => void;
  onType: (text: string) => void;
  onSubmit: () => void;
  onListen: () => void;
  onStop: () => void;
}) {
  return (
    <form
      className="relative"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <input
        ref={ref}
        value={value}
        readOnly={listening}
        onChange={(event) => onType(event.target.value)}
        enterKeyHint="done"
        autoComplete="off"
        autoCapitalize="off"
        aria-label="Say or type the order"
        placeholder={listening ? "Listening…" : placeholder}
        className="h-12 w-full rounded-lg border border-input bg-card pl-3.5 pr-28 text-base transition-colors placeholder:text-muted-foreground focus-visible:border-foreground focus-visible:outline-1 focus-visible:outline-offset-0"
      />
      <div className="absolute inset-y-0 right-0.5 flex items-center">
        {!listening && value.trim() && (
          <button
            type="submit"
            aria-label="Add to the bill"
            className="grid h-11 w-11 place-items-center rounded-md text-muted-foreground transition-transform hover:text-foreground active:scale-90"
          >
            <CornerDownLeft className="h-5 w-5" aria-hidden />
          </button>
        )}
        {!listening && !value.trim() && (
          <button
            type="button"
            aria-label={
              language === "hi-IN"
                ? "Listening for Hindi. Change to English"
                : "Listening for English. Change to Hindi"
            }
            onClick={() => onLanguage(language === "hi-IN" ? "en-IN" : "hi-IN")}
            className="h-11 min-w-14 rounded-md px-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            {language === "hi-IN" ? "हिंदी" : "English"}
          </button>
        )}
        {listening && (
          <span aria-hidden className="mr-2 flex h-5 items-center gap-[3px] text-key">
            {[0, 0.3, 0.12, 0.42, 0.2].map((delay, index) => (
              <span
                key={index}
                className="h-full w-[3px] rounded-full bg-current motion-safe:animate-[hearing_0.7s_ease-in-out_infinite]"
                style={{ animationDelay: `${delay}s` }}
              />
            ))}
          </span>
        )}
        <button
          type="button"
          aria-label={listening ? "Stop listening" : "Speak the order"}
          aria-pressed={listening}
          disabled={busy}
          onClick={listening ? onStop : onListen}
          className={cn(
            "grid h-11 w-11 place-items-center rounded-md transition-[background-color,color,transform] duration-100 active:scale-90",
            listening ? "bg-key text-key-foreground" : "hover:bg-secondary",
          )}
        >
          {listening ? (
            <Square className="h-4 w-4" fill="currentColor" aria-hidden />
          ) : (
            <Mic className="h-5 w-5" aria-hidden />
          )}
        </button>
      </div>
    </form>
  );
}

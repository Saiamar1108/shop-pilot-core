import { useCallback, useEffect, useRef, useState } from "react";
import { joinHeard } from "@/lib/heard";

type SpeechResult = ArrayLike<{ transcript: string }> & { isFinal: boolean };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<SpeechResult> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

export type SpeechLanguage = "en-IN" | "hi-IN";

// Long enough to look at the shelf between two items, short enough not to feel stuck.
const QUIET_MS = 1800;
// Some phones never say they have stopped.
const GIVE_UP_MS = 1500;

const PROBLEMS: Record<string, string> = {
  "not-allowed": "The microphone is blocked. Allow it in your browser, or type instead.",
  "service-not-allowed": "The microphone is blocked. Allow it in your browser, or type instead.",
  "audio-capture": "No microphone was found. Type instead.",
  network: "Voice needs internet, and it is not reachable. Type instead.",
  "no-speech": "Nothing was heard. Tap the microphone and try again, or type instead.",
  "language-not-supported": "This browser cannot listen in that language. Try English.",
};

function createRecognition(): Recognition | null {
  const scope = window as unknown as Record<string, (new () => Recognition) | undefined>;
  const Recognizer = scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
  return Recognizer ? new Recognizer() : null;
}

/**
 * Listens until the person stops talking or taps stop. `words` updates live.
 * `choose` picks among the browser's guesses for a phrase; without it the first is used.
 */
export function useSpeech(
  onHeard: (text: string) => void,
  {
    language = "en-IN",
    choose,
  }: { language?: SpeechLanguage; choose?: (guesses: string[]) => string } = {},
) {
  const [listening, setListening] = useState(false);
  const [words, setWords] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const session = useRef<{ finish: () => void; abandon: () => void } | null>(null);
  const latest = useRef({ onHeard, choose });
  latest.current = { onHeard, choose };

  useEffect(() => () => session.current?.abandon(), []);

  const start = useCallback(() => {
    if (session.current) return;

    let earlier = ""; // from before the browser stopped by itself
    let current = "";
    let recognition: Recognition | null = null;
    let finishing = false;
    let failed = false;
    let quiet: ReturnType<typeof setTimeout> | undefined;

    const close = (deliver: boolean) => {
      if (session.current !== self) return;
      session.current = null;
      clearTimeout(quiet);
      if (recognition) recognition.onresult = recognition.onerror = recognition.onend = null;
      setListening(false);
      setWords("");
      const heard = joinHeard([earlier, current]);
      if (deliver && heard) latest.current.onHeard(heard);
    };

    const finish = () => {
      if (finishing) return;
      finishing = true;
      clearTimeout(quiet);
      quiet = setTimeout(() => close(true), GIVE_UP_MS);
      recognition?.stop();
    };

    const listen = () => {
      recognition = createRecognition();
      if (!recognition) return false;
      recognition.lang = language;
      // Otherwise the browser stops at the first pause, in the middle of the order.
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 5;

      recognition.onresult = ({ results }) => {
        current = joinHeard(
          Array.from(results, (result) => {
            const guesses = Array.from(result, (guess) => guess.transcript.trim()).filter(Boolean);
            const pick = latest.current.choose;
            return result.isFinal && pick && guesses.length > 1
              ? pick(guesses)
              : (guesses[0] ?? "");
          }),
        );
        setWords(joinHeard([earlier, current]));
        if (finishing) return;
        clearTimeout(quiet);
        quiet = setTimeout(finish, QUIET_MS);
      };
      recognition.onerror = ({ error }) => {
        // Silence after something was said is simply the end of the order.
        if (error === "aborted" || (error === "no-speech" && (earlier || current))) return;
        failed = true;
        setProblem(PROBLEMS[error] ?? "Voice stopped working. Type instead.");
      };
      recognition.onend = () => {
        earlier = joinHeard([earlier, current]);
        current = "";
        // Phones may stop at every pause. Carry on until it has really gone quiet.
        if (!finishing && !failed && earlier) {
          try {
            if (listen()) return;
          } catch {
            // It will not start again, so use what was heard.
          }
        }
        close(true);
      };
      recognition.start();
      return true;
    };

    const self = {
      finish,
      abandon: () => {
        recognition?.abort();
        close(false);
      },
    };

    setProblem(null);
    setWords("");
    try {
      session.current = self;
      if (!listen()) {
        session.current = null;
        setProblem("This browser cannot listen. Type instead.");
        return;
      }
      setListening(true);
    } catch {
      session.current = null;
      setProblem("The microphone could not start. Try again, or type instead.");
    }
  }, [language]);

  const stop = useCallback(() => session.current?.finish(), []);

  return { listening, words, problem, start, stop };
}

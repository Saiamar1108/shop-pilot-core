import { useCallback, useEffect, useRef, useState } from "react";

type SpeechResult = { isFinal: boolean; 0: { transcript: string } };
type Recognition = {
  lang: string;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<SpeechResult> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

const PROBLEMS: Record<string, string> = {
  "not-allowed": "The microphone is blocked. Allow it in your browser, or type the order.",
  "service-not-allowed": "The microphone is blocked. Allow it in your browser, or type the order.",
  "audio-capture": "No microphone was found. Type the order instead.",
  network: "Voice needs internet, and it is not reachable. Type the order instead.",
  "no-speech": "Nothing was heard. Tap the microphone and try again, or type the order.",
};

function createRecognition(): Recognition | null {
  const scope = window as unknown as Record<string, (new () => Recognition) | undefined>;
  const Recognizer = scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
  return Recognizer ? new Recognizer() : null;
}

/** Listens for one spoken order. `words` updates live while the person is speaking. */
export function useSpeech(onHeard: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [words, setWords] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const recognition = useRef<Recognition | null>(null);
  const handleHeard = useRef(onHeard);
  handleHeard.current = onHeard;

  useEffect(() => () => recognition.current?.abort(), []);

  const start = useCallback(() => {
    const current = createRecognition();
    if (!current) {
      setProblem("This browser cannot listen. Type the order instead.");
      return;
    }

    let heard = "";
    current.lang = "en-IN";
    current.interimResults = true;
    current.onresult = ({ results }) => {
      heard = Array.from(results, (result) => result[0].transcript)
        .join(" ")
        .trim();
      setWords(heard);
    };
    current.onerror = ({ error }) => {
      if (error !== "aborted")
        setProblem(PROBLEMS[error] ?? "Voice stopped working. Type the order instead.");
    };
    current.onend = () => {
      recognition.current = null;
      setListening(false);
      setWords("");
      if (heard) handleHeard.current(heard);
    };

    setProblem(null);
    setWords("");
    try {
      current.start();
      recognition.current = current;
      setListening(true);
    } catch {
      setProblem("The microphone could not start. Try again, or type the order.");
    }
  }, []);

  const stop = useCallback(() => recognition.current?.stop(), []);

  return { listening, words, problem, start, stop };
}

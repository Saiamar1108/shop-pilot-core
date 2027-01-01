import { useEffect, useState } from "react";
import type { SpeechLanguage } from "@/hooks/use-speech";

const KEY = "sp_voice_language";

/** The language the microphone listens for, remembered on this device. */
export function useVoiceLanguage() {
  const [language, setLanguage] = useState<SpeechLanguage>("en-IN");
  useEffect(() => {
    if (localStorage.getItem(KEY) === "hi-IN") setLanguage("hi-IN");
  }, []);
  const change = (next: SpeechLanguage) => {
    setLanguage(next);
    localStorage.setItem(KEY, next);
  };
  return [language, change] as const;
}

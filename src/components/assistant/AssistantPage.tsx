import { DashboardLayout } from "@/components/DashboardLayout";
import { postAiChat, type AiChatHistoryEntry } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Bot,
  ChevronDown,
  ChevronUp,
  Mic,
  Send,
  Sparkles,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

type Msg = {
  role: "user" | "ai";
  text: string;
  card?: { title: string; value: string; icon: LucideIcon };
  collapsible?: boolean;
};

type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

type SpeechRecognitionWindow = Window & {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
};

const initial: Msg[] = [{ role: "ai", text: "How can I help with your business today?" }];

const prompts = [
  { icon: Sparkles, text: "How is my business today?" },
  { icon: Sparkles, text: "Which products should I reorder?" },
  { icon: Sparkles, text: "Who hasn't paid yet?" },
  { icon: Sparkles, text: "How can I increase profit?" },
  { icon: Sparkles, text: "Give me today's AI insights" },
];

const voiceCommands = [
  "how is my business today",
  "which products should i reorder",
  "who hasn't paid yet",
  "how can i increase profit",
  "give me today's ai insights",
  "ask anything about your business",
];

function buildConversationHistory(messages: Msg[], currentMessage: string): AiChatHistoryEntry[] {
  return [...messages, { role: "user", text: currentMessage }]
    .filter((entry) => entry.text.trim() && entry.text !== "Thinking...")
    .slice(-8)
    .map((entry) => ({
      role: entry.role === "user" ? "user" : "assistant",
      text: entry.text,
    }));
}

export function AssistantPage() {
  const [msgs, setMsgs] = useState<Msg[]>(initial);
  const [input, setInput] = useState("");
  const [listening, setListening] = useState(false);
  const [processingVoice, setProcessingVoice] = useState(false);
  const [recognitionSupported, setRecognitionSupported] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [expandedMessages, setExpandedMessages] = useState<Set<number>>(new Set());
  const chatEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const toggleExpand = useCallback((index: number) => {
    setExpandedMessages((prev) => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  }, []);

  const send = useCallback(
    async (text?: string) => {
      const nextMessage = (text ?? input).trim();
      if (!nextMessage || sending) return;

      const history = buildConversationHistory(msgs, nextMessage);

      setMsgs((current) => [
        ...current,
        { role: "user", text: nextMessage },
        { role: "ai", text: "Thinking..." },
      ]);
      setInput("");
      setSending(true);

      try {
        const response = await postAiChat(nextMessage, history);
        const reply =
          response.reply ?? response.message ?? "I couldn't generate a response right now.";
        const isCollapsible = reply.split("\n").length > 5;

        setMsgs((current) => {
          const next = current.slice(0, -1);
          return [...next, { role: "ai", text: reply, collapsible: isCollapsible }];
        });
      } catch {
        const fallbackReply =
          "I couldn't reach the assistant right now. Ask about sales, inventory, customers, invoices, suppliers, payments, analytics, products, or revenue.";
        const isCollapsible = fallbackReply.split("\n").length > 5;

        setMsgs((current) => {
          const next = current.slice(0, -1);
          return [...next, { role: "ai", text: fallbackReply, collapsible: isCollapsible }];
        });
      } finally {
        setSending(false);
      }
    },
    [input, msgs, sending],
  );

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs, sending]);

  useEffect(() => {
    const speechWindow = window as SpeechRecognitionWindow;
    const SpeechRecognition =
      speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setRecognitionSupported(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setListening(true);
      setVoiceStatus("Listening...");
      setSendError(null);
    };

    recognition.onresult = (event) => {
      const transcript = String(event.results[0][0].transcript || "").trim();
      setInput(transcript);
      setVoiceStatus("Processing...");
      setListening(false);

      const normalized = transcript.toLowerCase().trim();
      if (voiceCommands.includes(normalized)) {
        setProcessingVoice(true);
        send(transcript).finally(() => {
          setProcessingVoice(false);
          setVoiceStatus(null);
        });
      } else {
        setVoiceStatus("Speech captured. Press send to submit.");
      }
    };

    recognition.onerror = (event) => {
      setListening(false);
      setVoiceStatus(null);
      if (event.error === "not-allowed" || event.error === "permission-denied") {
        setSendError("Microphone permission denied.");
      } else {
        setSendError(`Voice recognition error: ${event.error}`);
      }
    };

    recognition.onend = () => {
      setListening(false);
      if (!processingVoice) {
        setVoiceStatus((prev) => (prev === "Listening..." ? null : prev));
      }
    };

    recognitionRef.current = recognition;
    setRecognitionSupported(true);

    return () => {
      recognition.stop?.();
      recognitionRef.current = null;
    };
  }, [processingVoice, send]);

  const toggleVoice = () => {
    if (!recognitionSupported) {
      setSendError("Voice not supported");
      return;
    }

    if (listening) {
      recognitionRef.current?.stop();
      return;
    }

    setSendError(null);
    setVoiceStatus("Listening...");
    recognitionRef.current?.start();
  };

  return (
    <DashboardLayout title="AI assistant">
      <div className="grid lg:grid-cols-[1fr_280px] gap-6 h-[calc(100dvh-11rem)] lg:h-[calc(100dvh-8rem)]">
        <div className="glass-card rounded-2xl flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {msgs.map((message, index) => (
              <div
                key={index}
                className={message.role === "user" ? "flex justify-end" : "flex gap-3"}
              >
                {message.role === "ai" && (
                  <div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl gradient-primary">
                    <Bot className="h-4 w-4 text-primary-foreground" />
                  </div>
                )}
                <div
                  className={
                    message.role === "user"
                      ? "gradient-primary text-primary-foreground rounded-2xl rounded-tr-sm px-4 py-2.5 max-w-lg shadow-md"
                      : "max-w-lg space-y-3"
                  }
                >
                  <div className="text-sm leading-relaxed whitespace-pre-wrap">
                    {message.collapsible && !expandedMessages.has(index) ? (
                      <div>
                        {message.text.split("\n").slice(0, 5).join("\n")}
                        <button
                          onClick={() => toggleExpand(index)}
                          className="text-xs text-primary mt-2 flex items-center gap-1 hover:underline"
                        >
                          <ChevronDown className="h-3 w-3" /> Show details
                        </button>
                      </div>
                    ) : message.collapsible && expandedMessages.has(index) ? (
                      <div>
                        {message.text}
                        <button
                          onClick={() => toggleExpand(index)}
                          className="text-xs text-primary mt-2 flex items-center gap-1 hover:underline"
                        >
                          <ChevronUp className="h-3 w-3" /> Show less
                        </button>
                      </div>
                    ) : (
                      message.text
                    )}
                  </div>
                  {message.card && (
                    <div className="glass-card rounded-xl p-4 flex items-center gap-3">
                      <div className="grid h-10 w-10 place-items-center rounded-lg bg-accent-brand/10 text-accent-brand">
                        <message.card.icon className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="text-xs text-muted-foreground">{message.card.title}</div>
                        <div className="font-semibold">{message.card.value}</div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

          <div className="p-4 border-t border-border">
            <div className="mb-3 flex gap-2 overflow-x-auto lg:hidden">
              {prompts.map((prompt) => (
                <button
                  key={prompt.text}
                  onClick={() => send(prompt.text)}
                  disabled={sending}
                  className="flex shrink-0 items-center gap-1.5 rounded-full border border-input bg-card px-3 py-1.5 text-sm transition-colors hover:bg-accent disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <prompt.icon className="h-3 w-3 text-primary" /> {prompt.text}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 p-2 rounded-xl border border-border bg-background focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 transition">
              <div className="relative flex items-center">
                <Button
                  variant="ghost"
                  size="icon"
                  className={`h-9 w-9 shrink-0 ${listening ? "text-destructive" : "text-primary"}`}
                  onClick={toggleVoice}
                  disabled={sending || !recognitionSupported}
                  aria-label={listening ? "Stop listening" : "Ask by voice"}
                  title={recognitionSupported ? undefined : "This browser does not support voice input"}
                >
                  <Mic className="h-4 w-4" />
                </Button>
                {listening && (
                  <span className="absolute -right-3 top-1/2 -translate-y-1/2 flex items-center gap-1">
                    <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
                    <span className="h-1.5 w-1.5 rounded-full bg-primary/80 animate-ping" />
                    <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse delay-150" />
                  </span>
                )}
              </div>
              <div className="flex-1">
                <Input
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={(event) => event.key === "Enter" && send()}
                  placeholder="Ask about sales, stock or dues"
                  aria-label="Your question"
                  disabled={sending}
                  className="border-0 shadow-none focus-visible:ring-0 focus-visible:border-0 bg-transparent"
                />
                {(voiceStatus || sendError || processingVoice) && (
                  <div className="text-xs mt-1 text-muted-foreground">
                    {processingVoice ? "Processing..." : sendError || voiceStatus}
                  </div>
                )}
              </div>
              <Button
                size="icon"
                onClick={() => send()}
                className="shrink-0"
                aria-label="Send"
                disabled={sending}
              >
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>

        <div className="hidden lg:block space-y-4">
          <div className="glass-card rounded-2xl p-5">
            <div className="mb-2 px-3 font-medium">
              Try asking
            </div>
            <div className="space-y-2">
              {prompts.map((prompt) => (
                <button
                  key={prompt.text}
                  onClick={() => send(prompt.text)}
                  disabled={sending}
                  className="w-full text-left text-sm px-3 py-2 rounded-lg hover:bg-secondary transition flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <prompt.icon className="h-3.5 w-3.5 text-primary shrink-0" />
                  {prompt.text}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}

import type { Answer } from "@/lib/ask";

export type ChatMessage =
  | { from: "you"; text: string }
  | { from: "shop"; answer: Answer }
  | { from: "server"; text: string }
  | { from: "problem"; question: string };

// Kept while moving between pages, so following a link does not lose the conversation.
let kept: ChatMessage[] = [];
export const keptChat = () => kept;
export const keepChat = (messages: ChatMessage[]) => void (kept = messages);

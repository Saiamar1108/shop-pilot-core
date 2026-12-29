import { createFileRoute } from "@tanstack/react-router";
import { AssistantPage } from "@/components/assistant/AssistantPage";
import { requireAuth } from "@/lib/auth-guard";

export const Route = createFileRoute("/assistant")({
  ssr: false, // the session lives in the browser, so the server cannot check it
  beforeLoad: requireAuth,
  head: () => ({ meta: [{ title: "AI Assistant — ShopPilot AI" }] }),
  component: AssistantPage,
});

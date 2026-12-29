import { createFileRoute, Link } from "@tanstack/react-router";
import { MotionConfig } from "framer-motion";
import { Zap } from "lucide-react";
import { BillingDemo } from "@/components/landing/BillingDemo";
import { ShopAfter } from "@/components/landing/ShopAfter";
import { useTryBilling } from "@/components/landing/use-try-billing";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";

const TITLE = "ShopPilot AI — Say the order, and the bill is ready";
const ABOUT =
  "Billing, stock and dues for small shops. Speak or type an order and the bill writes itself. Try it on this page without signing up.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: ABOUT },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: ABOUT },
    ],
  }),
  component: LandingPage,
});

const MORE = [
  {
    title: "It hears how you talk",
    text: "“Do atta, ek namak” works as well as English. If a word could mean two things, it asks.",
  },
  {
    title: "Bad internet does not cost you",
    text: "If the connection drops while you bill, tap again. The same bill is never made twice.",
  },
  {
    title: "Dues without the awkward call",
    text: "One WhatsApp message covers everything a customer owes. You check it and press send.",
  },
  {
    title: "Order before you run out",
    text: "It shows what will finish first and writes the order to each supplier.",
  },
  {
    title: "Ask your shop a question",
    text: "Who owes me money? What sells the most? The answers come from your own bills.",
  },
  {
    title: "Your records are yours",
    text: "Download every bill, product and customer as spreadsheets whenever you want.",
  },
];

function LandingPage() {
  const demo = useTryBilling();
  const { user } = useAuth();

  const buttons = user ? (
    <Button variant="key" className="h-12 px-6 text-base font-semibold" asChild>
      <Link to="/dashboard">Open your shop</Link>
    </Button>
  ) : (
    <>
      <Button className="h-12 px-6 text-base font-semibold" asChild>
        <Link to="/register">Create your shop</Link>
      </Button>
      <Button variant="outline" className="h-12 bg-card px-6 text-base" asChild>
        <Link to="/login" search={{ demo: true }}>
          Open the demo shop
        </Link>
      </Button>
    </>
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-background">
        <header className="sticky top-0 z-20 border-b border-border bg-background">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 md:h-16 md:px-6">
            <Link to="/" className="flex items-center gap-2.5">
              <span className="grid h-8 w-8 place-items-center rounded-md bg-primary text-primary-foreground">
                <Zap className="h-4 w-4" fill="currentColor" aria-hidden />
              </span>
              <span className="font-semibold">ShopPilot AI</span>
            </Link>
            {user ? (
              <Button className="h-11" asChild>
                <Link to="/dashboard">Open your shop</Link>
              </Button>
            ) : (
              <nav aria-label="Account" className="flex gap-1">
                <Button variant="ghost" className="h-11" asChild>
                  <Link to="/login">Sign in</Link>
                </Button>
                <Button className="h-11 max-sm:hidden" asChild>
                  <Link to="/register">Create your shop</Link>
                </Button>
              </nav>
            )}
          </div>
        </header>

        <main>
          <div className="mx-auto grid max-w-6xl gap-6 px-4 pb-14 pt-7 md:px-6 md:pb-20 md:pt-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:gap-14">
            <div className="lg:sticky lg:top-32 lg:self-start lg:pt-14">
              <h1 className="max-w-lg text-[2rem] font-semibold leading-[1.1] tracking-tight md:text-5xl">
                Say the order, and the bill is ready
              </h1>
              <p className="mt-3 max-w-md text-muted-foreground md:mt-5 md:text-lg">
                Billing, stock and dues for small shops. This is the real billing screen, so try it
                here. No sign-up.
              </p>
              <div className="mt-8 hidden flex-wrap gap-3 lg:flex">{buttons}</div>
            </div>
            <BillingDemo demo={demo} />
            <div className="flex flex-col gap-3 sm:flex-row lg:hidden">{buttons}</div>
          </div>

          <ShopAfter demo={demo} />

          <section aria-labelledby="more" className="mx-auto max-w-6xl px-4 py-14 md:px-6 md:py-20">
            <h2 id="more" className="text-2xl font-semibold leading-tight md:text-3xl">
              Made for a busy counter
            </h2>
            <dl className="mt-6 grid gap-x-14 md:mt-8 md:grid-cols-2">
              {MORE.map((item) => (
                <div key={item.title} className="border-t border-border py-5">
                  <dt className="font-semibold">{item.title}</dt>
                  <dd className="mt-1 max-w-prose text-muted-foreground">{item.text}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="border-t border-border">
            <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-14 md:flex-row md:items-center md:justify-between md:px-6">
              <h2 className="max-w-md text-2xl font-semibold leading-tight">
                {user ? "Your shop is waiting" : "Set up your shop, or look around ours first"}
              </h2>
              <div className="flex flex-col gap-3 sm:flex-row">{buttons}</div>
            </div>
          </section>
        </main>

        <footer className="border-t border-border">
          <p className="mx-auto max-w-6xl px-4 py-6 text-sm text-muted-foreground md:px-6">
            ShopPilot AI. The names and amounts on this page are samples.
          </p>
        </footer>
      </div>
    </MotionConfig>
  );
}

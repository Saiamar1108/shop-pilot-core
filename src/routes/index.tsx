import { createFileRoute, Link } from "@tanstack/react-router";
import { MotionConfig } from "framer-motion";
import { type CSSProperties, useState } from "react";
import { Arrival, SKIP_IF_SEEN } from "@/components/landing/Arrival";
import { BillingDemo } from "@/components/landing/BillingDemo";
import { Fills } from "@/components/landing/Fills";
import { Journey } from "@/components/landing/Journey";
import { LiveShops } from "@/components/landing/LiveShops";
import { ShopAfter } from "@/components/landing/ShopAfter";
import { Talk } from "@/components/landing/Talk";
import { useLiveCount } from "@/components/landing/use-live-count";
import { useTryBilling } from "@/components/landing/use-try-billing";
import { Logo } from "@/components/kit/Logo";
import { Finale } from "@/components/landing/Finale";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";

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
    scripts: [{ children: SKIP_IF_SEEN }],
  }),
  component: LandingPage,
});

const HEADLINE = "Say the order, and the bill is ready";

const PROMISES = [
  {
    title: "Bad internet never bills twice",
    text: "If the connection drops while you bill, tap again. The same bill is never made twice.",
  },
  {
    title: "Dues without the awkward call",
    text: "One WhatsApp message covers everything a customer owes. You check it and press send.",
  },
  {
    title: "Ask your shop anything",
    text: "Who owes me money? What sells the most? The answers come from your own bills.",
  },
  {
    title: "Your records stay yours",
    text: "Download every bill, product and customer as spreadsheets whenever you want.",
  },
];

function LandingPage() {
  const demo = useTryBilling();
  const live = useLiveCount();
  const { user } = useAuth();
  const [pointed, setPointed] = useState(0);
  const paid = demo.shop.bills.filter((bill) => bill.paid).length;

  const big = "h-14 px-7 text-lg font-semibold";
  const buttons = user ? (
    <Button className={cn(big, "bg-white text-[#18181b] hover:bg-white/90")} asChild>
      <Link to="/dashboard">Open your shop</Link>
    </Button>
  ) : (
    <>
      <Button className={cn(big, "bg-white text-[#18181b] hover:bg-white/90")} asChild>
        <Link to="/register">Create your shop</Link>
      </Button>
      <Button
        className={cn(big, "border-2 border-white bg-transparent text-white hover:bg-white/15")}
        asChild
      >
        <Link to="/login" search={{ demo: true }}>
          Open the demo shop
        </Link>
      </Button>
    </>
  );

  return (
    <MotionConfig reducedMotion="user">
      <Arrival />
      {/* clip, not hidden: hidden would stop the header and the journey from sticking. */}
      <div className="min-h-screen overflow-x-clip bg-background">
        <header className="sticky top-0 z-20 bg-background">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 md:h-16 md:px-6">
            <Link
              to="/"
              onPointerEnter={() => setPointed((count) => count + 1)}
              className="flex min-h-11 items-center gap-2.5"
            >
              <span className="arrive-logo">
                {/* It also flies when a visitor's bill is paid. */}
                <Logo play={paid + pointed} />
              </span>
              <span className="arrive-name text-base font-semibold">ShopPilot AI</span>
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
          <div className="bg-[#c9400b] text-white">
            <div className="mx-auto grid max-w-6xl gap-9 px-4 pb-16 pt-10 md:px-6 md:pb-24 md:pt-16 lg:min-h-[calc(100svh-4rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] lg:items-start lg:gap-14">
              <div className="lg:pt-8">
                <h1 className="text-[3.1rem] font-semibold leading-[0.98] tracking-[-0.04em] sm:text-7xl lg:text-[5.4rem]">
                  <span className="sr-only">{HEADLINE}</span>
                  <span aria-hidden>
                    {HEADLINE.split(" ").map((word, index) => (
                      <span key={index}>
                        <span className="arrive-word">
                          <span style={{ "--i": index } as CSSProperties}>{word}</span>
                        </span>{" "}
                      </span>
                    ))}
                  </span>
                </h1>
                <p className="arrive-soft mt-5 max-w-md text-lg leading-snug md:mt-7 md:text-xl">
                  Billing, stock and dues for small shops. This is the real billing screen, so go
                  ahead and use it.
                </p>
                <div className="arrive-soft mt-8 hidden flex-wrap gap-3 lg:flex">{buttons}</div>
              </div>
              <div className="arrive-card">
                <BillingDemo demo={demo} />
              </div>
              <div className="flex flex-col gap-3 sm:flex-row lg:hidden">{buttons}</div>
            </div>
          </div>

          <ShopAfter demo={demo} />
          <LiveShops live={live} />
          <Journey />
          <Talk />

          <section aria-labelledby="promises" className="bg-[#18181b] text-white">
            <div className="mx-auto max-w-6xl px-4 py-20 md:px-6 md:py-32">
              <h2 id="promises" className="text-lg text-white/70">
                Made for a busy counter
              </h2>
              <dl className="mt-8 space-y-14 md:mt-12 md:space-y-24">
                {PROMISES.map((item) => (
                  <div key={item.title}>
                    <dt className="text-balance text-[2.5rem] font-semibold leading-none tracking-[-0.03em] md:text-7xl">
                      <Fills outline="[-webkit-text-stroke:1px_rgb(255_255_255/0.5)]">
                        {item.title}
                      </Fills>
                    </dt>
                    <dd className="mt-4 max-w-md text-white/75 md:text-lg">{item.text}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </section>

          <section aria-labelledby="start" className="overflow-hidden bg-[#c9400b] text-white">
            <div className="mx-auto max-w-6xl px-4 pt-20 md:px-6 md:pt-32">
              <h2
                id="start"
                className="max-w-2xl text-4xl font-semibold leading-[1.02] tracking-[-0.03em] md:text-6xl"
              >
                {user ? "Your shop is waiting" : "The next customer is already at the counter"}
              </h2>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">{buttons}</div>
            </div>
            <Finale />
            <p className="mx-auto max-w-6xl px-4 pb-6 text-sm md:px-6">
              The names and amounts on this page are samples.{" "}
              <Link
                to="/install"
                className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
              >
                Install it on your phone
              </Link>
            </p>
          </section>
        </main>
      </div>
    </MotionConfig>
  );
}

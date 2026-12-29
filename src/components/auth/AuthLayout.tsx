import { Link } from "@tanstack/react-router";
import { Zap } from "lucide-react";
import type { ReactNode } from "react";

type AuthLayoutProps = {
  children: ReactNode;
  title: string;
  subtitle: string;
};

const sampleItems = [
  { name: "Aashirvaad Atta 5kg", qty: 1, price: 285 },
  { name: "Tata Salt 1kg", qty: 2, price: 28 },
  { name: "Fortune Sunflower Oil 1L", qty: 1, price: 145 },
];
const sampleTotal = sampleItems.reduce((sum, item) => sum + item.qty * item.price, 0);

export function AuthLayout({ children, title, subtitle }: AuthLayoutProps) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <aside className="hidden border-r border-border bg-secondary p-10 lg:flex lg:flex-col xl:p-14">
        <Brand />
        <div className="my-auto max-w-md py-10">
          <h2 className="text-3xl font-semibold leading-[1.2]">{title}</h2>
          <p className="mt-3 text-lg text-muted-foreground">{subtitle}</p>

          <div
            className="mt-10 rounded-xl border border-border bg-card p-5 shadow-[0_16px_40px_-24px_rgb(0_0_0/0.3)]"
            aria-hidden
          >
            <div className="text-lg font-semibold">Your shop</div>
            <ul className="mt-3 divide-y divide-border border-y border-border">
              {sampleItems.map((item) => (
                <li key={item.name} className="flex justify-between gap-3 py-2">
                  <span>
                    {item.name}
                    <span className="ml-2 text-muted-foreground">× {item.qty}</span>
                  </span>
                  <span>₹{item.qty * item.price}</span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="font-medium">To pay</span>
              <span className="figure text-2xl">₹{sampleTotal}</span>
            </div>
          </div>
        </div>
      </aside>

      <main className="flex flex-col px-4 py-6 sm:px-6 lg:px-10">
        <div className="lg:hidden">
          <Brand />
        </div>
        <div className="m-auto w-full max-w-md py-8">{children}</div>
      </main>
    </div>
  );
}

function Brand() {
  return (
    <Link to="/" className="flex min-h-11 w-fit items-center gap-2.5">
      <span className="grid h-8 w-8 place-items-center rounded-md bg-primary text-primary-foreground">
        <Zap className="h-4 w-4" fill="currentColor" aria-hidden />
      </span>
      <span className="font-display text-base font-semibold">ShopPilot AI</span>
    </Link>
  );
}

import {
  motion,
  type MotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { buildUpiPaymentUrl } from "@/lib/invoice";
import { qrPath } from "@/lib/invoice/qr";
import { BILL, PLANE } from "@/lib/logo-shape";

const ACTS = [
  {
    title: "He says it",
    text: "Two atta, one salt, five Maggi. Every item finds its own line on the bill.",
  },
  {
    title: "He pays it",
    text: "A QR code for the exact amount. An empty number is still owed. A solid one is yours.",
  },
  {
    title: "The shelf knows",
    text: "Five Maggi leave the count the moment the bill is made, and you see what to reorder.",
  },
  {
    title: "His copy flies",
    text: "WhatsApp opens with the bill already written. You just press send.",
  },
];
/** Where each act starts, as a share of the whole scroll. */
const AT = [0, 0.3, 0.52, 0.72, 1];

const ORDER = [
  { said: "Rahul", from: [-0.9, -0.55] },
  { said: "two atta", name: "Aashirvaad Atta 5kg", qty: 2, amount: "₹640", from: [1, -0.35] },
  { said: "one salt", name: "Tata Salt 1kg", qty: 1, amount: "₹28", from: [-1, 0.2] },
  { said: "five Maggi", name: "Maggi Noodles 560g", qty: 5, amount: "₹600", from: [0.95, 0.4] },
];
const LINE_TOP = [52, 92, 122, 152];
const PACKS = 11;
const SOLD = 5;

/** One bill, followed from the first word to the customer's phone as the page is scrolled. */
export function Journey() {
  const still = useReducedMotion();
  const track = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: track, offset: ["start start", "end end"] });
  const p = useSpring(scrollYProgress, { stiffness: 260, damping: 40, restDelta: 0.0005 });
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 64rem)");
    const read = () => setWide(query.matches);
    read();
    query.addEventListener("change", read);
    return () => query.removeEventListener("change", read);
  }, []);

  if (still) return <StillJourney />;
  return (
    <section ref={track} aria-labelledby="journey" className="relative h-[440svh] bg-muted">
      <h2 id="journey" className="sr-only">
        What happens to one order
      </h2>
      <div className="sticky top-0 h-svh overflow-hidden">
        <div className="mx-auto grid h-full max-w-6xl grid-rows-[auto_1fr] px-4 pt-20 md:px-6 lg:grid-cols-[22rem_1fr] lg:grid-rows-1 lg:gap-10 lg:pt-16">
          <ol className="relative h-32 lg:h-auto lg:self-center lg:pb-56">
            {ACTS.map((act, index) => (
              <Caption key={act.title} p={p} index={index} {...act} />
            ))}
          </ol>
          <Stage p={p} wide={wide} />
        </div>
      </div>
    </section>
  );
}

function Caption({
  p,
  index,
  title,
  text,
}: {
  p: MotionValue<number>;
  index: number;
  title: string;
  text: string;
}) {
  const [start, end] = [AT[index], AT[index + 1]];
  const last = index === ACTS.length - 1;
  const opacity = useTransform(
    p,
    [start - 0.02, start + 0.02, end - 0.03, end],
    [index === 0 ? 1 : 0, 1, 1, last ? 1 : 0],
  );
  const y = useTransform(
    p,
    [start - 0.02, start + 0.03, end - 0.03, end],
    [28, 0, 0, last ? 0 : -28],
  );
  return (
    <motion.li style={{ opacity, y: index === 0 ? 0 : y }} className="absolute inset-x-0 top-0">
      <h3 className="text-4xl font-semibold leading-none tracking-tight md:text-6xl">{title}</h3>
      <p className="mt-3 max-w-sm text-muted-foreground md:mt-5 md:text-lg">{text}</p>
    </motion.li>
  );
}

function Stage({ p, wide }: { p: MotionValue<number>; wide: boolean }) {
  // The bill makes room for the shelf, then comes back to be folded.
  const billX = useTransform(p, [0.52, 0.58, 0.7, 0.76], [0, wide ? -150 : 0, wide ? -150 : 0, 0]);
  const billY = useTransform(p, [0.52, 0.58, 0.7, 0.76], [0, wide ? 0 : -52, wide ? 0 : -52, 0]);
  const billScale = useTransform(p, [0.52, 0.58, 0.7, 0.76], [1, 0.82, 0.82, 1]);

  // The logo colours cover the paper first, so it is never see-through.
  const paper = useTransform(p, [0.779, 0.78], [1, 0]);
  const folded = useTransform(p, [0.758, 0.778], [0, 1]);
  const left = useTransform(p, [0.79, 0.86], [BILL.left, PLANE.left]);
  const right = useTransform(p, [0.79, 0.86], [BILL.right, PLANE.right]);
  const flyX = useTransform(p, [0.86, 0.9, 0.97], [0, -30, wide ? 520 : 260]);
  const flyY = useTransform(p, [0.86, 0.9, 0.97], [0, 40, -460]);
  const flyScale = useTransform(p, [0.86, 0.97], [1, 0.45]);

  return (
    <div aria-hidden className="relative">
      <div className="absolute left-1/2 top-1/2 h-0 w-0 scale-[0.8] max-lg:-mt-4 [@media(min-height:50rem)]:scale-100 lg:scale-110 lg:[@media(min-height:46rem)]:scale-[1.3]">
        <motion.div style={{ x: billX, y: billY, scale: billScale }} className="absolute">
          <motion.div style={{ opacity: paper }} className="absolute -left-[140px] -top-[200px]">
            <Paper p={p} />
          </motion.div>
          <motion.svg
            viewBox="0 0 48 48"
            className="absolute -left-[240px] -top-[240px] h-[480px] w-[480px] overflow-visible"
            style={{ opacity: folded, x: flyX, y: flyY, scale: flyScale }}
          >
            <motion.path d={left} className="fill-foreground" />
            <motion.path d={right} className="fill-key" />
          </motion.svg>
        </motion.div>
        {ORDER.map((word, index) => (
          <Word key={word.said} p={p} index={index} wide={wide} />
        ))}
        <Shelf p={p} wide={wide} />
        <Message p={p} />
      </div>
    </div>
  );
}

/** When the word at `index` lands on the bill. */
const lands = (index: number) => 0.075 + index * 0.05;

function Word({ p, index, wide }: { p: MotionValue<number>; index: number; wide: boolean }) {
  const { said, from } = ORDER[index];
  const land = lands(index);
  const spread = wide ? 200 : 105;
  const range = [land - 0.075, land - 0.03, land];
  const x = useTransform(p, range, [from[0] * spread, from[0] * spread * 0.7, -40]);
  const y = useTransform(p, range, [from[1] * 270, from[1] * 220, LINE_TOP[index] - 190]);
  const scale = useTransform(p, range, [1, 1.12, 0.5]);
  const opacity = useTransform(p, [land - 0.012, land], [1, 0]);
  return (
    <motion.span
      style={{ x, y, scale, opacity }}
      className="absolute left-0 top-0 whitespace-nowrap rounded-lg bg-key px-4 py-2 text-xl font-semibold text-key-foreground lg:text-2xl"
    >
      {said}
    </motion.span>
  );
}

function Appears({
  p,
  at,
  className,
  children,
}: {
  p: MotionValue<number>;
  at: number;
  className?: string;
  children: ReactNode;
}) {
  const opacity = useTransform(p, [at - 0.012, at + 0.004], [0, 1]);
  const x = useTransform(p, [at - 0.012, at + 0.012], [-10, 0]);
  return (
    <motion.div style={{ opacity, x }} className={className}>
      {children}
    </motion.div>
  );
}

const TEETH =
  "polygon(0 0, 100% 0, 100% 370px, 245px 100%, 210px 370px, 175px 100%, 140px 370px, 105px 100%, 70px 370px, 35px 100%, 0 370px)";

/** The bill itself. It is the same size and shape as the bill in the logo. */
function Paper({ p }: { p: MotionValue<number> }) {
  const link = buildUpiPaymentUrl({
    upiId: "freshmart@example", // no bank uses "example", so nobody can be paid by mistake
    payeeName: "Sample shop",
    amount: 1268,
    note: "FM-0256",
  });
  const code = useMemo(() => qrPath(link), [link]);
  const total = useTransform(p, (value) => {
    const landed = [0, 640, 28, 600].filter((_, index) => value >= lands(index));
    return `₹${landed.reduce((sum, amount) => sum + amount, 0).toLocaleString("en-IN")}`;
  });
  const drawn = useTransform(p, [0.3, 0.38], ["inset(0 0 100% 0)", "inset(0 0 0% 0)"]);
  const codeGone = useTransform(p, [0.42, 0.44], [1, 0]);
  const filled = useTransform(p, [0.42, 0.48], ["inset(100% 0 0 0)", "inset(0% 0 0 0)"]);
  const tick = useTransform(p, [0.44, 0.49], [0, 1]);
  return (
    <div className="[filter:drop-shadow(0_24px_32px_rgb(24_24_27/0.18))]">
      <div
        className="relative h-[400px] w-[280px] bg-white px-6 pt-6 text-[#18181b]"
        style={{ clipPath: TEETH }}
      >
        <p className="flex justify-between text-sm text-[#63636b]">
          FreshMart Grocery <span>FM-0256</span>
        </p>
        <Appears p={p} at={lands(0)} className="mt-1 text-lg font-semibold">
          Rahul Kumar
        </Appears>
        <div className="mt-3">
          {ORDER.slice(1).map((item, index) => (
            <Appears
              key={item.said}
              p={p}
              at={lands(index + 1)}
              className="flex h-[30px] items-center justify-between text-[15px]"
            >
              <span>
                {item.qty} × {item.name}
              </span>
              <span className="font-semibold">{item.amount}</span>
            </Appears>
          ))}
        </div>
        <div className="mt-2 flex items-end justify-between border-t border-[#e6e6e9] pt-3">
          <span className="text-sm text-[#63636b]">Total</span>
          <span className="relative text-4xl font-semibold leading-none tracking-tight">
            <motion.span className="text-transparent [-webkit-text-stroke:1.2px_#18181b]">
              {total}
            </motion.span>
            <motion.span style={{ clipPath: filled }} className="absolute inset-0">
              {total}
            </motion.span>
          </span>
        </div>
        <div className="relative mt-5 h-[104px]">
          <motion.svg
            viewBox={`0 0 ${code.size} ${code.size}`}
            shapeRendering="crispEdges"
            className="absolute left-1/2 top-0 h-[104px] w-[104px] -translate-x-1/2"
            style={{ clipPath: drawn, opacity: codeGone }}
          >
            <path d={code.path} fill="#18181b" />
          </motion.svg>
          <motion.div
            style={{ opacity: tick, scale: tick }}
            className="absolute inset-0 grid place-content-center justify-items-center gap-2 font-semibold"
          >
            <svg viewBox="0 0 48 48" className="h-14 w-14">
              <circle cx="24" cy="24" r="22" fill="#18181b" />
              <motion.path
                d="M14 25l7 7 13-15"
                fill="none"
                stroke="#fff"
                strokeWidth="4"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ pathLength: tick }}
              />
            </svg>
            Paid by UPI
          </motion.div>
        </div>
      </div>
    </div>
  );
}

function Shelf({ p, wide }: { p: MotionValue<number>; wide: boolean }) {
  const opacity = useTransform(p, [0.54, 0.58, 0.7, 0.73], [0, 1, 1, 0]);
  const y = useTransform(p, [0.54, 0.59], [40, 0]);
  const left = useTransform(p, (value) => {
    const gone = Math.floor(((value - 0.6) / 0.07) * SOLD) + 1;
    return String(PACKS - Math.min(SOLD, Math.max(0, gone)));
  });
  const low = useTransform(p, [0.665, 0.68], [0, 1]);
  return (
    <motion.div
      style={{ opacity, y }}
      className={
        wide ? "absolute -top-24 left-4 w-60" : "absolute -left-[150px] top-[138px] w-[300px]"
      }
    >
      <p className="flex items-baseline justify-between text-foreground">
        <span className="font-semibold">Maggi on the shelf</span>
        <span className="text-4xl font-semibold tracking-tight lg:text-6xl">
          <motion.span>{left}</motion.span>
        </span>
      </p>
      <div className="mt-3 flex gap-1.5 border-b-4 border-foreground">
        {Array.from({ length: PACKS }, (_, index) => (
          <Pack key={index} p={p} index={index} />
        ))}
      </div>
      <motion.p style={{ opacity: low }} className="mt-3 font-semibold text-tint-foreground">
        Running low. Time to reorder.
      </motion.p>
    </motion.div>
  );
}

function Pack({ p, index }: { p: MotionValue<number>; index: number }) {
  const turn = PACKS - 1 - index;
  const start = 0.6 + (turn / SOLD) * 0.07;
  const sold = turn < SOLD;
  const y = useTransform(p, [start, start + 0.025], [0, sold ? -90 : 0]);
  const rotate = useTransform(p, [start, start + 0.025], [0, sold ? 35 : 0]);
  const opacity = useTransform(p, [start + 0.008, start + 0.025], [1, sold ? 0 : 1]);
  return (
    <motion.span
      style={{ y, rotate, opacity }}
      className="h-12 flex-1 rounded-t-sm bg-key lg:h-16"
    />
  );
}

function Message({ p }: { p: MotionValue<number> }) {
  const opacity = useTransform(p, [0.9, 0.93], [0, 1]);
  const y = useTransform(p, [0.9, 0.95], [70, 0]);
  const scale = useTransform(p, [0.9, 0.95], [0.85, 1]);
  return (
    <motion.div
      style={{ opacity, y, scale }}
      className="absolute -left-[150px] -top-[90px] w-[300px] rounded-2xl rounded-bl-sm border border-border bg-card p-5 text-card-foreground shadow-lg"
    >
      <p className="text-sm text-muted-foreground">To Rahul Kumar</p>
      <p className="mt-2 text-[17px] leading-snug">
        Hello Rahul, here is your bill FM-0256 from FreshMart Grocery. ₹1,268, paid. Thank you!
      </p>
      <p className="mt-4 rounded-lg bg-key py-2.5 text-center font-semibold text-key-foreground">
        Send
      </p>
    </motion.div>
  );
}

/** The same story for people who ask for less motion. */
const StillJourney = () => (
  <section aria-labelledby="journey" className="bg-muted">
    <div className="mx-auto max-w-6xl px-4 py-14 md:px-6 md:py-20">
      <h2 id="journey" className="text-3xl font-semibold tracking-tight">
        What happens to one order
      </h2>
      <ol className="mt-8 grid gap-8 md:grid-cols-2">
        {ACTS.map((act) => (
          <li key={act.title}>
            <h3 className="text-2xl font-semibold">{act.title}</h3>
            <p className="mt-2 max-w-sm text-muted-foreground">{act.text}</p>
          </li>
        ))}
      </ol>
    </div>
  </section>
);

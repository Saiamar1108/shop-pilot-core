import { type CSSProperties, useEffect } from "react";
import { WRITING } from "@/lib/logo-shape";

const SEEN = "sp_arrived";
const LENGTH_MS = 3100;
let playedAlready = false;

// Runs while the page is still being read, so a returning visitor never sees a flash of it.
export const SKIP_IF_SEEN = `try{if(sessionStorage.getItem("${SEEN}"))document.documentElement.dataset.arrived=""}catch(e){}`;

/** Where each plane comes from, its curve to the middle, and how far along it already is. */
const FLOCK = [
  { d: "M-520 -300 C-300 -340 -240 60 -90 -60 S-20 -10 0 0", start: -0.36 },
  { d: "M520 -380 C330 -200 260 -260 160 -90 S30 -20 0 0", start: -0.28 },
  { d: "M-480 420 C-360 200 -160 330 -120 130 S-20 30 0 0", start: -0.22 },
  { d: "M540 300 C340 380 280 60 150 110 S30 20 0 0", start: -0.32 },
  { d: "M40 -560 C-120 -380 140 -260 30 -140 S0 -30 0 0", start: -0.16 },
  { d: "M-60 560 C130 400 -90 300 60 170 S10 30 0 0", start: -0.26 },
];
const NAME = "ShopPilot AI";

/** The two halves of the logo. Their shapes are in arrival.css. */
const Halves = () => (
  <>
    <span className="arrival-half is-left" />
    <span className="arrival-half is-right" />
  </>
);

/** Planes from every side become one bill, the name appears, and the logo flies to its place. */
export function Arrival() {
  const skipped = playedAlready;

  useEffect(() => {
    const root = document.documentElement;
    try {
      sessionStorage.setItem(SEEN, "1");
    } catch {
      // Storage is blocked: it simply plays again next time.
    }
    const finish = () => {
      playedAlready = true;
      root.dataset.arrived = "";
      clearTimeout(timer);
      for (const event of EVENTS) window.removeEventListener(event, finish);
    };
    const EVENTS = ["pointerdown", "keydown", "wheel", "touchmove"] as const;
    const timer = setTimeout(finish, playedAlready ? 0 : LENGTH_MS);
    for (const event of EVENTS) window.addEventListener(event, finish, { passive: true });
    return () => {
      clearTimeout(timer);
      for (const event of EVENTS) window.removeEventListener(event, finish);
    };
  }, []);

  if (skipped) return null;
  return (
    <div aria-hidden>
      <div className="arrival">
        <div className="arrival-sky">
          <svg>
            {FLOCK.map(({ d, start }) => (
              <path
                key={d}
                d={d}
                pathLength={100}
                className="arrival-trail"
                style={{ "--start": `${start}s` } as CSSProperties}
              />
            ))}
          </svg>
          {FLOCK.map(({ d, start }) => (
            <span
              key={d}
              className="arrival-plane"
              style={{ offsetPath: `path("${d}")`, "--start": `${start}s` } as CSSProperties}
            >
              <Halves />
            </span>
          ))}
        </div>
        <p className="arrival-name">
          {[...NAME].map((letter, index) => (
            <span key={index} style={{ "--i": index } as CSSProperties}>
              {letter}
            </span>
          ))}
        </p>
      </div>
      <div className="arrival-mark">
        <Halves />
        <svg viewBox="0 0 48 48" className="arrival-writing">
          <path d={WRITING.left} />
          <path d={WRITING.right} />
        </svg>
      </div>
    </div>
  );
}

import { type CSSProperties, useEffect } from "react";

const SEEN = "sp_arrived";
const LENGTH_MS = 3500;
let playedAlready = false;

// Runs while the page is still being read, so a returning visitor never sees a flash of it.
export const SKIP_IF_SEEN = `try{if(sessionStorage.getItem("${SEEN}"))document.documentElement.dataset.arrived=""}catch(e){}`;

const NAME = "ShopPilot AI";

/** What is printed on the bill. Each part of the sheet shows its own piece of it. */
const Print = () => (
  <svg viewBox="0 0 200 280">
    <path d="M56 122H92M30 160H88M30 192H76M30 224H82M112 160H128M112 192H140M112 224H128" />
  </svg>
);

/** One half of the sheet, with the two flaps that fold in on it. */
const Side = ({ side }: { side: "left" | "right" }) => (
  <div className={`arrival-side is-${side}`}>
    <div className="arrival-paper arrival-middle">
      <Print />
      <span className="arrival-tuck" />
    </div>
    <div className="arrival-flap arrival-wing">
      <span className="arrival-paper">
        <Print />
      </span>
      <span className="arrival-tuck" />
      <span className="arrival-back" />
    </div>
    <div className="arrival-flap arrival-corner" />
  </div>
);

/** A bill folds itself into the paper plane of the logo, which then flies to its place. */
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
        <div className="arrival-table">
          <div className="arrival-sheet">
            <Side side="left" />
            <Side side="right" />
          </div>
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
        <div className="arrival-wings">
          <span className="arrival-half is-left" />
          <span className="arrival-half is-right" />
        </div>
      </div>
    </div>
  );
}

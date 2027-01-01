import { useMemo } from "react";
import type { Puzzle, RelayGroup } from "../api/client";
import { cellDigit } from "../utils/relay";

/**
 * The full-screen finale when a relay's last question is solved
 * (docs/relay/relay.md, Phase 4): the chain's questions light up one by one from the
 * first, each carried letter travelling on to the next with its digit, then a
 * confetti burst on "Relay complete". Much bigger than a single solve's dialog,
 * on purpose.
 */

interface Hop {
  label: string;
  digit: number | undefined;
}

/** The letters carried from member i to member i + 1, with their digits. */
function hopsOf(group: RelayGroup, puzzles: Map<string, Puzzle>): Hop[][] {
  return group.members.slice(0, -1).map((m, i) => {
    const next = group.members[i + 1];
    const taker = puzzles.get(next.puzzleId);
    return m.labels
      .filter((l) => l.role === "out")
      .flatMap((l) => {
        const into = next.labels.find((x) => x.role === "in" && x.label === l.label);
        if (!into) return [];
        const digit = taker ? cellDigit(taker.puzzleType, taker.canonRepr, into.r, into.c) : undefined;
        return [{ label: l.label, digit: digit && digit > 0 ? digit : undefined }];
      });
  });
}

const STEP = 0.32; // seconds between lighting one question and the next
const CONFETTI_COLORS = ["#ffd54f", "#ff7043", "#4fc3f7", "#81c784", "#ba68c8", "#f06292", "#fff176"];

export default function RelayCelebration({
  group,
  name,
  puzzles,
  bonusXp,
  onContinue,
}: {
  group: RelayGroup;
  name: string;
  puzzles: Map<string, Puzzle>;
  /** The relay bonus the server counted, when it reported one. */
  bonusXp: number | null;
  onContinue: () => void;
}) {
  const hops = useMemo(() => hopsOf(group, puzzles), [group, puzzles]);
  const n = group.members.length;
  const finale = n * STEP + 0.4;
  const confetti = useMemo(
    () =>
      Array.from({ length: 90 }, (_, i) => ({
        left: Math.random() * 100,
        delay: finale + Math.random() * 0.8,
        duration: 2.4 + Math.random() * 2,
        size: 6 + Math.random() * 8,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        drift: (Math.random() - 0.5) * 160,
        spin: Math.random() * 720 - 360,
        round: Math.random() < 0.3,
      })),
    [finale]
  );

  return (
    <div className="relay-celebration" role="dialog" aria-label="Relay complete">
      <style>{CSS}</style>
      <div className="relay-celebration-confetti" aria-hidden>
        {confetti.map((c, i) => (
          <span
            key={i}
            style={{
              left: `${c.left}%`,
              width: c.size,
              height: c.round ? c.size : c.size * 0.45,
              borderRadius: c.round ? "50%" : 2,
              background: c.color,
              animationDelay: `${c.delay}s`,
              animationDuration: `${c.duration}s`,
              ["--drift" as string]: `${c.drift}px`,
              ["--spin" as string]: `${c.spin}deg`,
            }}
          />
        ))}
      </div>

      <div className="relay-celebration-body">
        <div className="relay-celebration-kicker">Question relay</div>
        <div className="relay-celebration-name">{name}</div>

        <div className="relay-celebration-chain">
          {group.members.map((m, i) => {
            const p = puzzles.get(m.puzzleId);
            return (
              <div key={m.puzzleId} className="relay-celebration-link">
                <div className="relay-celebration-tile" style={{ animationDelay: `${i * STEP}s` }}>
                  <div className="relay-celebration-tile-title">{p?.title || `#${i + 1}`}</div>
                  <div className="relay-celebration-tile-type">{p?.puzzleTypeJpLabel ?? ""}</div>
                  <div className="relay-celebration-tile-check" style={{ animationDelay: `${i * STEP + 0.3}s` }}>✓</div>
                </div>
                {i < n - 1 && (
                  <div className="relay-celebration-hop">
                    <div className="relay-celebration-hop-line" style={{ animationDelay: `${i * STEP + STEP * 0.4}s` }} />
                    {hops[i].map((h, k) => (
                      <div
                        key={h.label}
                        className="relay-celebration-baton"
                        style={{ animationDelay: `${i * STEP + STEP * 0.3 + k * 0.08}s`, top: `${20 - k * 20}px` }}
                      >
                        {h.label}
                        {h.digit !== undefined && <span> = {h.digit}</span>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="relay-celebration-title" style={{ animationDelay: `${finale}s` }}>
          Relay complete!
        </div>
        <div className="relay-celebration-stats" style={{ animationDelay: `${finale + 0.3}s` }}>
          {n} question{n === 1 ? "" : "s"} solved in a chain
          {bonusXp ? <> · <strong>+{bonusXp.toLocaleString()} XP</strong> relay bonus</> : null}
        </div>
        <button className="relay-celebration-continue" style={{ animationDelay: `${finale + 0.6}s` }} onClick={onContinue}>
          Continue
        </button>
      </div>
    </div>
  );
}

const CSS = `
.relay-celebration { position: fixed; inset: 0; z-index: 2000; overflow: auto;
  background: radial-gradient(ellipse at 50% 30%, #3b2a6b 0%, #1a1433 55%, #0c0a1a 100%);
  color: #fff; display: flex; align-items: center; justify-content: center;
  animation: rc-fade 0.4s ease-out both; }
.relay-celebration-body { position: relative; z-index: 1; max-width: 960px; width: 100%;
  padding: 2rem 1rem 2.5rem; text-align: center; }
.relay-celebration-kicker { letter-spacing: 0.3em; text-transform: uppercase; font-size: 0.75rem; color: #c5b8ff; }
.relay-celebration-name { font-size: 1.3rem; font-weight: 600; margin: 0.3rem 0 1.6rem; }
.relay-celebration-chain { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; row-gap: 1.6rem; }
.relay-celebration-link { display: flex; align-items: center; }
.relay-celebration-tile { position: relative; width: 84px; height: 84px; border-radius: 12px;
  background: #2a2350; border: 2px solid #4a4180; display: flex; flex-direction: column;
  align-items: center; justify-content: center; opacity: 0.35;
  animation: rc-light 0.5s ease-out forwards; }
.relay-celebration-tile-title { font-weight: 700; font-size: 0.95rem; }
.relay-celebration-tile-type { font-size: 0.6rem; color: #d8d0ff; margin-top: 2px; padding: 0 4px;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 78px; }
.relay-celebration-tile-check { position: absolute; top: -9px; right: -9px; width: 22px; height: 22px;
  border-radius: 50%; background: #2e7d32; font-size: 0.8rem; line-height: 22px; opacity: 0;
  animation: rc-pop 0.4s ease-out forwards; }
.relay-celebration-hop { position: relative; width: 46px; height: 84px; }
.relay-celebration-hop-line { position: absolute; left: 4px; right: 4px; top: 41px; height: 3px;
  background: #ffd54f; transform-origin: left; transform: scaleX(0); animation: rc-line 0.3s ease-out forwards; }
.relay-celebration-baton { position: absolute; left: 0; font-size: 0.7rem; font-weight: 700; color: #1a1433;
  background: #ffd54f; border-radius: 8px; padding: 1px 5px; white-space: nowrap; opacity: 0;
  animation: rc-baton 0.5s cubic-bezier(.3,.7,.4,1) forwards; }
.relay-celebration-title { font-size: 2.6rem; font-weight: 800; margin-top: 2rem; opacity: 0;
  background: linear-gradient(90deg, #ffd54f, #ff8a65, #f06292, #ffd54f); background-size: 200% auto;
  -webkit-background-clip: text; background-clip: text; color: transparent;
  animation: rc-title 0.7s cubic-bezier(.2,1.4,.4,1) forwards, rc-shine 3s linear infinite; }
.relay-celebration-stats { margin-top: 0.6rem; color: #e6e0ff; opacity: 0; animation: rc-up 0.5s ease-out forwards; }
.relay-celebration-continue { margin-top: 1.6rem; padding: 0.6rem 2.2rem; font-size: 1rem; font-weight: 600;
  border: none; border-radius: 999px; background: #ffd54f; color: #1a1433; cursor: pointer; opacity: 0;
  animation: rc-up 0.5s ease-out forwards; }
.relay-celebration-confetti { position: fixed; inset: 0; pointer-events: none; overflow: hidden; }
.relay-celebration-confetti span { position: absolute; top: -20px; opacity: 0;
  animation-name: rc-fall; animation-timing-function: linear; animation-fill-mode: forwards; }
@keyframes rc-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes rc-light { 0% { opacity: 0.35; transform: scale(1); }
  60% { opacity: 1; transform: scale(1.18); background: #6a4fd8; border-color: #ffd54f; box-shadow: 0 0 24px #ffd54f; }
  100% { opacity: 1; transform: scale(1); background: #4b3aa6; border-color: #ffd54f; box-shadow: 0 0 10px rgba(255,213,79,.5); } }
@keyframes rc-pop { 0% { opacity: 0; transform: scale(0); } 70% { opacity: 1; transform: scale(1.3); } 100% { opacity: 1; transform: scale(1); } }
@keyframes rc-line { to { transform: scaleX(1); } }
@keyframes rc-baton { 0% { opacity: 0; transform: translateX(-30px); } 30% { opacity: 1; } 100% { opacity: 1; transform: translateX(0); } }
@keyframes rc-title { 0% { opacity: 0; transform: scale(0.4); } 100% { opacity: 1; transform: scale(1); } }
@keyframes rc-shine { to { background-position: 200% center; } }
@keyframes rc-up { 0% { opacity: 0; transform: translateY(12px); } 100% { opacity: 1; transform: none; } }
@keyframes rc-fall { 0% { opacity: 1; transform: translate(0, 0) rotate(0); }
  100% { opacity: 0.9; transform: translate(var(--drift), 105vh) rotate(var(--spin)); } }
@media (prefers-reduced-motion: reduce) {
  .relay-celebration *, .relay-celebration { animation-duration: 0.01s !important; animation-delay: 0s !important; }
  .relay-celebration-confetti { display: none; }
}
`;

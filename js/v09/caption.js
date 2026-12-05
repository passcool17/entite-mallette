// Caption scroll timing: the last line stays fully visible for CAP_HOLD ms
// before the spoken line is replaced. Scroll finishes earlier when the
// real audio is shorter than the word-count estimate.
export const CAP_HOLD = 2000;

export function captionScrollTiming(holdMs, keep = CAP_HOLD) {
  const hold = Math.max(0, Number(holdMs) || 0);
  const k = Math.max(0, Number(keep) || 0);
  const finishAt = Math.max(0, hold - k);
  const delay = finishAt <= 0 ? 0 : Math.min(800, Math.max(200, Math.round(finishAt * 0.15)));
  const dur = Math.max(0, finishAt - delay);
  return { delay, dur, finishAt, keep: k };
}

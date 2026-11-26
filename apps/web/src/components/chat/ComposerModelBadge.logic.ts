// Geometry for the composer's model badge, in a 40-unit square centered on (20, 20).
// Angles are degrees clockwise from 3 o'clock, so -90 is the top.
export const BADGE_CENTER = 20;
const NAME_RADIUS = 14.5;
// The ring runs through the middle of the name's letters, not under them.
export const RING_RADIUS = 16.9;
export const RING_STROKE = 2.4;
// Clear space between the ring's ends and the name, kept constant for any name length. The
// round caps reach half the stroke past each end, so the gap grows with it.
const RING_GAP_UNITS = 4.5 + RING_STROKE / 2;

export const RIDE_MS = 1150;
export const CLOSE_MS = 180;

function point(radius: number, degrees: number) {
  const radians = (degrees * Math.PI) / 180;
  const x = BADGE_CENTER + radius * Math.cos(radians);
  const y = BADGE_CENTER + radius * Math.sin(radians);
  return `${x.toFixed(2)} ${y.toFixed(2)}`;
}

export function arcPath(radius: number, from: number, to: number): string {
  const largeArc = to - from > 180 ? 1 : 0;
  return `M ${point(radius, from)} A ${radius} ${radius} 0 ${largeArc} 1 ${point(radius, to)}`;
}

/** The arc the resting name sits on: centred over the top, with room for long names to wrap. */
export const NAME_PATH = arcPath(NAME_RADIUS, 140, 400);

const toDegrees = (radians: number) => (radians * 180) / Math.PI;
const gapDegrees = () => toDegrees(RING_GAP_UNITS / RING_RADIUS);

/** Where the ring starts and ends around a resting name `nameLength` units long. */
export function ringSpan(nameLength: number): { start: number; end: number } {
  const half = toDegrees(nameLength / 2 / NAME_RADIUS) + gapDegrees();
  return { start: -90 + half, end: 270 - half };
}

/**
 * How lit the used part of the ring is, 0 to 1: gray until 20 points before the warning
 * level, then blending to full colour at it.
 */
export function contextHeat(usedPercent: number, warningPercent: number): number {
  return Math.min(1, Math.max(0, (usedPercent - (warningPercent - 20)) / 20));
}

/** The short name, unless shortening left only a number; then the family stays ("GPT-6 Astra"). */
export function badgeModelName(shortName: string, fullName: string): string {
  return /^\d/.test(shortName) ? fullName : shortName;
}

const easeInOut = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);

/**
 * One frame of the entrance. The name rides a roller-coaster track: straight down the right
 * side (long enough to hold the whole name), tangent into the loop at 3 o'clock, round to the
 * top. The ring trails the name's tail, then its last piece closes after the ride.
 */
export function rideFrame(ms: number, nameLength: number) {
  const run = nameLength + 3;
  const c = BADGE_CENTER;
  const r = NAME_RADIUS;
  const track = `M ${c + r} ${c - run} L ${c + r} ${c} A ${r} ${r} 0 1 1 ${c - r} ${c} A ${r} ${r} 0 1 1 ${c + r} ${c}`;
  const { start, end } = ringSpan(nameLength);
  if (ms < RIDE_MS) {
    const eased = easeInOut(ms / RIDE_MS);
    const middle = nameLength / 2 + 1 + (run + r * 1.5 * Math.PI - nameLength / 2 - 1) * eased;
    const tail = toDegrees((middle - nameLength / 2 - run) / r);
    return {
      track,
      startOffset: middle,
      logoDegrees: 360 * eased,
      ring: { from: Math.max(start, 0), to: Math.min(end, tail - gapDegrees()) },
      done: false,
    };
  }
  const closing = easeInOut(Math.min(1, (ms - RIDE_MS) / CLOSE_MS));
  return {
    track,
    startOffset: null,
    logoDegrees: 0,
    ring: { from: Math.max(start, -90 * closing), to: end },
    done: ms >= RIDE_MS + CLOSE_MS,
  };
}

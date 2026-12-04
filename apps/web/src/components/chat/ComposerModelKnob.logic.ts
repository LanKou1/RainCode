// Geometry for the badge's knob. Angles are degrees clockwise from 12 o'clock. The badge sits in
// the composer's bottom-left corner, so the scales sweep up and to the right of it, staying on the
// composer that becomes the knob's screen.

const ARC_START = -10;
// Ends at 3 o'clock, leaving the strip under the knob clear for the context bar.
const ARC_END = 90;

/** Where each of `count` detents sits, evenly spread along the sweep. */
export function knobDetentAngles(count: number): number[] {
  if (count <= 0) return [];
  if (count === 1) return [(ARC_START + ARC_END) / 2];
  return Array.from(
    { length: count },
    (_, index) => ARC_START + (index * (ARC_END - ARC_START)) / (count - 1),
  );
}

/** The detent closest to `angle`, going the shorter way round. */
export function nearestDetent(angle: number, angles: ReadonlyArray<number>): number {
  let best = 0;
  let bestDistance = Infinity;
  angles.forEach((detent, index) => {
    const distance = Math.abs(((((angle - detent) % 360) + 540) % 360) - 180);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  });
  return best;
}

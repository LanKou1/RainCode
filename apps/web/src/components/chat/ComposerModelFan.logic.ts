// Layout for the model dial: the composer's model badge, enlarged. The provider logo sits in the
// middle, the models ride the inside of the ring like the badge's name, and the ring is context.
// Angles are degrees clockwise from 12 o'clock.

export const DIAL_SIZE = 236;
/** Room either side of the disc for the neighbouring providers and the speed keys. */
export const DIAL_MARGIN = 56;
export const FAN_WIDTH = DIAL_SIZE + DIAL_MARGIN * 2;
export const FAN_HEIGHT = DIAL_SIZE + 4;
export const DIAL_CENTER_X = FAN_WIDTH / 2;
export const DIAL_CENTER_Y = DIAL_SIZE / 2;
export const RING_RADIUS = DIAL_SIZE / 2 - 7;
/** Where model names sit: their baseline, just inside the ring. */
export const NAME_RADIUS = RING_RADIUS - 16;
/** How far above the badge the dial floats, so it clears the composer's text. */
export const FAN_LIFT = 76;
/** The badge's centre sits this far below the popup's bottom edge. */
export const APEX_BELOW = 14 + FAN_LIFT;
/** Names past this angle from the top are hidden; they would read sideways. */
export const DIAL_VISIBLE_DEGREES = 132;

const NAME_GAP_PX = 18;

/**
 * The angle each model's name is turned to, so the highlighted one sits at 12 o'clock and the
 * rest follow round the ring in order, each spaced by its own width.
 */
export function dialAngles(
  widths: ReadonlyArray<number>,
  highlight: number,
  radius: number,
): number[] {
  const toDegrees = (px: number) => (px / radius) * (180 / Math.PI);
  const centres: number[] = [];
  widths.forEach((width, index) => {
    const previous = centres[index - 1];
    const previousWidth = widths[index - 1] ?? 0;
    centres.push(
      previous === undefined
        ? 0
        : previous + toDegrees(previousWidth / 2 + NAME_GAP_PX + width / 2),
    );
  });
  const origin = centres[highlight] ?? 0;
  return centres.map((centre) => centre - origin);
}

/** An SVG arc around the dial's centre, from one angle to another, clockwise. */
export function dialArc(radius: number, from: number, to: number): string {
  const at = (degrees: number) => {
    const radians = ((degrees - 90) * Math.PI) / 180;
    return `${(DIAL_CENTER_X + radius * Math.cos(radians)).toFixed(2)} ${(DIAL_CENTER_Y + radius * Math.sin(radians)).toFixed(2)}`;
  };
  const largeArc = to - from > 180 ? 1 : 0;
  return `M ${at(from)} A ${radius} ${radius} 0 ${largeArc} 1 ${at(to)}`;
}

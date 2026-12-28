type Rgb = readonly [number, number, number];

export interface UmbrellaColor {
  /** A panel something is happening in. */
  readonly base: Rgb;
  /** A quiet one. */
  readonly deep: Rgb;
}

const WHITE_UMBRELLA: UmbrellaColor = { base: [240, 241, 244], deep: [150, 155, 168] };
const INK_UMBRELLA: UmbrellaColor = { base: [52, 54, 64], deep: [120, 124, 138] };

/** RainCode: the umbrella cloths, in the order projects take them. Saved by position: only append. */
export const UMBRELLA_COLORS: ReadonlyArray<UmbrellaColor> = [
  { base: [250, 200, 46], deep: [205, 138, 18] },
  { base: [66, 118, 250], deep: [34, 70, 176] },
  WHITE_UMBRELLA,
  { base: [240, 92, 92], deep: [166, 42, 54] },
  { base: [46, 196, 172], deep: [18, 118, 110] },
  { base: [255, 156, 190], deep: [190, 84, 122] },
  { base: [156, 126, 255], deep: [94, 68, 190] },
  { base: [170, 200, 84], deep: [102, 126, 40] },
];

/** A saved color as cloth; the white one would vanish on a light screen, so it turns to ink. */
export function umbrellaColorAt(index: number | undefined, dark: boolean): UmbrellaColor {
  const color = UMBRELLA_COLORS[index ?? 0] ?? UMBRELLA_COLORS[0]!;
  return color === WHITE_UMBRELLA && !dark ? INK_UMBRELLA : color;
}

/**
 * Gives each project without a color the least used one. Returns `saved` itself when nothing is
 * new, so a project keeps its color as others come and go.
 */
export function assignUmbrellaColors(
  saved: Readonly<Record<string, number>>,
  projectKeys: ReadonlyArray<string>,
): Readonly<Record<string, number>> {
  const missing = projectKeys.filter((key) => saved[key] === undefined);
  if (missing.length === 0) return saved;
  const uses = UMBRELLA_COLORS.map(() => 0);
  for (const index of Object.values(saved)) uses[index] = (uses[index] ?? 0) + 1;
  const next = { ...saved };
  for (const key of missing) {
    const index = uses.indexOf(Math.min(...uses.slice(0, UMBRELLA_COLORS.length)));
    next[key] = index;
    uses[index]! += 1;
  }
  return next;
}

export const rgb = (color: ReadonlyArray<number>) =>
  `rgb(${color.map((channel) => Math.round(channel)).join(",")})`;

export function mixRgb(from: Rgb, to: Rgb, amount: number): Rgb {
  const at = (index: 0 | 1 | 2) => from[index] + (to[index] - from[index]) * amount;
  return [at(0), at(1), at(2)];
}

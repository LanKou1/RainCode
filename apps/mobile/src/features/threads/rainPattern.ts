// RainCode: the geometry of a sheet of rain. Each sheet is one still drawing twice as tall as it
// needs to be, slid down a cell at a time, so any number of drops costs one moving view.

export const RAIN_CELL = 6;
export const DOT_RADIUS = 1.7;

/** One display dot as a path, so many dots of a colour draw as a single shape. */
export function dotPath(cx: number, cy: number): string {
  const d = DOT_RADIUS * 2;
  return `M${cx - DOT_RADIUS},${cy}a${DOT_RADIUS},${DOT_RADIUS} 0 1,0 ${d},0a${DOT_RADIUS},${DOT_RADIUS} 0 1,0 -${d},0`;
}

export interface RainDrop {
  readonly col: number;
  readonly row: number;
}

/** How many cells a sheet slides before it repeats. */
export function rainPeriod(rows: number): number {
  return rows * 2;
}

/** Drops scattered evenly over one period of a sheet, the same ones on every render. */
export function rainDrops(input: {
  readonly count: number;
  readonly cols: number;
  readonly rows: number;
  readonly sheet: number;
}): RainDrop[] {
  const period = rainPeriod(input.rows);
  // The R2 low-discrepancy sequence: drops spread out instead of clumping or lining up.
  return Array.from({ length: input.count }, (_, index) => ({
    col: Math.floor((((index + 1) * 0.7548777 + input.sheet * 0.37) % 1) * input.cols),
    row: Math.floor((((index + 1) * 0.5698403 + input.sheet * 0.21) % 1) * period),
  }));
}

/** The rows a drop's cell shows at in the drawing, so sliding by one period lands on itself. */
export function rainRepeats(row: number, rows: number): number[] {
  const period = rainPeriod(rows);
  const first = ((row % period) + period) % period;
  return first < rows ? [first, first + period] : [first];
}

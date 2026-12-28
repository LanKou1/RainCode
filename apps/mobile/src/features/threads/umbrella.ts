import { mixRgb, rgb, type UmbrellaColor } from "../../lib/umbrellaColors";
import type { ThreadCardMark } from "./threadListCards";

// RainCode: an open umbrella seen from above, one panel per thread.

export const UMBRELLA_PANELS = 8;
export const UMBRELLA_RADIUS = 142;
/** How far a panel slides out when its thread needs you. */
const PULL = 23;
/** Half the drawing's side: a pulled panel's tip still fits. */
export const UMBRELLA_HALF = UMBRELLA_RADIUS + PULL + 3;

const PANEL_DEGREES = 360 / UMBRELLA_PANELS;
const FIRST_RIB_DEGREES = -112;
const LIGHT_DEGREES = 125;
const DARK_GROUND = [24, 25, 30] as const;
const LIGHT_GROUND = [214, 215, 221] as const;
const WHITE = [255, 255, 255] as const;
const SHADE = [120, 126, 140] as const;

type Point = readonly [number, number];
const polar = (radius: number, degrees: number): Point => [
  radius * Math.cos((degrees * Math.PI) / 180),
  radius * Math.sin((degrees * Math.PI) / 180),
];
const at = (point: Point) => `${point[0].toFixed(1)} ${point[1].toFixed(1)}`;

/** The angle of a panel's middle, before the umbrella turns. */
export const panelDegrees = (index: number) => FIRST_RIB_DEGREES + (index + 0.5) * PANEL_DEGREES;

/** One half of the cloth between two ribs; the rim dips toward the middle. */
function halfPanel(index: number, side: -1 | 1) {
  const middle = panelDegrees(index);
  const tip = polar(UMBRELLA_RADIUS, middle + side * (PANEL_DEGREES / 2));
  const bend = polar(UMBRELLA_RADIUS * 0.862, middle + side * 9.5);
  const dip = polar(UMBRELLA_RADIUS * 0.845, middle);
  return { tip, bend, dip, path: `M0 0L${at(tip)}Q${at(bend)} ${at(dip)}Z` };
}

const PANELS = Array.from({ length: UMBRELLA_PANELS }, (_, index) => ({
  left: halfPanel(index, -1),
  right: halfPanel(index, 1),
}));

export const UMBRELLA_OUTLINE = `${PANELS.map(
  ({ left, right }, index) =>
    `${index === 0 ? "M" : "L"}${at(left.tip)}Q${at(left.bend)} ${at(left.dip)}Q${at(right.bend)} ${at(right.tip)}`,
).join("")}Z`;

export interface UmbrellaPanel {
  readonly x: number;
  readonly y: number;
  readonly left: { readonly path: string; readonly fill: string };
  readonly right: { readonly path: string; readonly fill: string };
  readonly rib: { readonly path: string; readonly stroke: string };
}

/** Cloth and shading for each panel. The light stays put as the umbrella turns. */
export function umbrellaPanels(input: {
  readonly marks: ReadonlyArray<ThreadCardMark>;
  readonly color: UmbrellaColor;
  readonly turn: number;
  readonly dark: boolean;
}): ReadonlyArray<UmbrellaPanel> {
  const { marks, color, turn, dark } = input;
  const ground = dark ? DARK_GROUND : LIGHT_GROUND;
  return PANELS.map(({ left, right }, index) => {
    const mark = marks[index];
    const middle = panelDegrees(index);
    const pulled = mark === "needs-you";
    const cloth =
      mark === undefined || mark === null || mark === "failed" ? color.deep : color.base;
    const shown = mark === undefined ? 0.2 : mark === "failed" ? 0.5 : 1;
    const fill = (side: -1 | 1) => {
      if (pulled) {
        return rgb(side < 0 ? mixRgb(cloth, WHITE, dark ? 0.6 : 0.16) : mixRgb(cloth, SHADE, 0.28));
      }
      const light = Math.cos(((middle + side * 30 + turn + LIGHT_DEGREES) * Math.PI) / 180);
      const lit =
        light > 0 ? mixRgb(cloth, WHITE, light * 0.3) : mixRgb(cloth, [0, 0, 0], -light * 0.34);
      return rgb(mixRgb(ground, lit, shown));
    };
    const [x, y] = pulled ? polar(PULL, middle) : ([0, 0] as const);
    return {
      x,
      y,
      left: { path: left.path, fill: fill(-1) },
      right: { path: right.path, fill: fill(1) },
      rib: {
        path: `M0 0L${at(left.tip)}`,
        stroke:
          mark === undefined
            ? dark
              ? "rgba(255,255,255,0.1)"
              : "rgba(0,0,0,0.1)"
            : "rgba(15,14,18,0.4)",
      },
    };
  });
}

/** Where rain lands on a working panel, from the umbrella's middle. */
export function panelRainPoints(index: number): ReadonlyArray<Point> {
  const middle = panelDegrees(index);
  return [polar(59, middle - 9), polar(93, middle + 8), polar(106, middle - 11)];
}

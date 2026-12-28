/** RainCode: how the phone's Home lays out its project cards. */
export const HOME_LAYOUTS = ["classic", "umbrellas", "window", "live", "tiles"] as const;
export type HomeLayout = (typeof HOME_LAYOUTS)[number];

export function isHomeLayout(value: unknown): value is HomeLayout {
  return HOME_LAYOUTS.some((layout) => layout === value);
}

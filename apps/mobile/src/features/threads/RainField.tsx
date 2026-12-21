import { Animated, type ColorValue } from "react-native";
import { Path, Svg } from "react-native-svg";

import { useRainStep } from "./rain-step";
import { dotPath, RAIN_CELL, rainDrops, rainPeriod, rainRepeats } from "./rainPattern";

// Near rain falls faster and brighter than far rain.
const SHEETS = [
  { stepMs: 80, opacity: 1 },
  { stepMs: 110, opacity: 0.7 },
  { stepMs: 150, opacity: 0.45 },
] as const;
/** A dotted drop from its head up: the tail fades out. */
const TAIL = [1, 0.6, 0.35, 0.18] as const;
const STREAK_CELLS = 4;

export type RainStyle = "dots" | "streaks";

function RainSheet(props: {
  readonly sheet: number;
  readonly drops: number;
  readonly cols: number;
  readonly rows: number;
  readonly color: ColorValue;
  readonly look: RainStyle;
}) {
  const { stepMs, opacity } = SHEETS[props.sheet]!;
  const period = rainPeriod(props.rows);
  const step = useRainStep({ stepMs, steps: period });
  const drops = rainDrops({
    count: props.drops,
    cols: props.cols,
    rows: props.rows,
    sheet: props.sheet,
  });
  const width = props.cols * RAIN_CELL;
  const height = (period + props.rows) * RAIN_CELL;
  return (
    <Animated.View
      style={{
        position: "absolute",
        left: 0,
        top: -period * RAIN_CELL,
        opacity,
        transform: [{ translateY: Animated.multiply(step, RAIN_CELL) }],
      }}
    >
      <Svg width={width} height={height}>
        {props.look === "dots" ? (
          TAIL.map((fade, up) => (
            <Path
              key={fade}
              d={drops
                .flatMap((drop) =>
                  rainRepeats(drop.row - up, props.rows).map((row) =>
                    dotPath((drop.col + 0.5) * RAIN_CELL, (row + 0.5) * RAIN_CELL),
                  ),
                )
                .join("")}
              fill={props.color}
              fillOpacity={fade}
            />
          ))
        ) : (
          <Path
            d={drops
              .flatMap((drop) =>
                [-period, 0, period].map(
                  (shift) =>
                    `M${drop.col * RAIN_CELL + 2},${(drop.row + shift) * RAIN_CELL}v${STREAK_CELLS * RAIN_CELL}`,
                ),
              )
              .join("")}
            stroke={props.color}
            strokeWidth={2}
            strokeLinecap="round"
          />
        )}
      </Svg>
    </Animated.View>
  );
}

/** Three sheets of rain at different depths. `drops` is how many each sheet carries. */
export function RainField(props: {
  readonly drops: number;
  readonly cols: number;
  readonly rows: number;
  readonly color: ColorValue;
  readonly look: RainStyle;
}) {
  if (props.drops <= 0 || props.cols <= 0) return null;
  return SHEETS.map((sheet, index) => <RainSheet key={sheet.stepMs} sheet={index} {...props} />);
}

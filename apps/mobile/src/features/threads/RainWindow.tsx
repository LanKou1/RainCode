import { useGT } from "gt-react-native";
import { useId, useState } from "react";
import { View } from "react-native";
import { Circle, Defs, Pattern, Rect, Svg } from "react-native-svg";

import { AppText as Text } from "../../components/ui/AppText";
import { DOT_FONT_FAMILY, TE_FONT_FAMILIES } from "../../lib/fontFamilies";
import { RainField } from "./RainField";
import { DOT_RADIUS, RAIN_CELL } from "./rainPattern";
import {
  ThreadCardScopeMenu,
  useInkDisplayStyle,
  useSummaryLabels,
  type ThreadCardScope,
  type ThreadCardSummary,
} from "./thread-list-cards";

// RainCode: the Home display as a dot-matrix window. Rain is agents working, the water under it
// is what finished today, and the word is the web sidebar's weather report.

const ROWS = 19;
const MAX_WATER_ROWS = 6;
const MAX_WORKING = 9;

function useWeather(busy: number) {
  const gt = useGT();
  if (busy === 0) return gt({ context: "sidebar weather: nothing going on" })`Clear`;
  if (busy <= 2) return gt({ context: "sidebar weather: a little going on" })`Drizzle`;
  if (busy <= 5) return gt({ context: "sidebar weather: a fair amount going on" })`Light rain`;
  return gt({ context: "sidebar weather: a lot going on" })`Storm`;
}

/** A sheet of unlit or lit display dots. */
function DotGrid(props: {
  readonly cols: number;
  readonly rows: number;
  readonly color: string;
  readonly ground?: string;
}) {
  const id = `rain-dots-${useId().replaceAll(":", "")}`;
  const width = props.cols * RAIN_CELL;
  const height = props.rows * RAIN_CELL;
  return (
    <Svg width={width} height={height}>
      <Defs>
        <Pattern id={id} width={RAIN_CELL} height={RAIN_CELL} patternUnits="userSpaceOnUse">
          <Circle cx={RAIN_CELL / 2} cy={RAIN_CELL / 2} r={DOT_RADIUS} fill={props.color} />
        </Pattern>
      </Defs>
      {props.ground ? <Rect width={width} height={height} fill={props.ground} /> : null}
      <Rect width={width} height={height} fill={`url(#${id})`} />
    </Svg>
  );
}

export function RainWindow(props: ThreadCardSummary & { readonly scope: ThreadCardScope | null }) {
  const labels = useSummaryLabels();
  const ink = useInkDisplayStyle();
  const weather = useWeather(props.needYou + props.working);
  const [cols, setCols] = useState(0);
  const water = Math.min(props.doneToday, MAX_WATER_ROWS);
  const drops =
    props.working === 0 ? 0 : Math.round(2 + 2.5 * Math.min(props.working, MAX_WORKING));
  const counts = [
    { value: props.needYou, label: labels.needYou, lit: props.needYou > 0 },
    { value: props.working, label: labels.working, lit: false },
    { value: props.doneToday, label: labels.doneToday, lit: false },
  ];
  return (
    <View className="mx-3 mb-2.5 rounded-[18px]" style={ink}>
      <View
        className="mx-2 mt-2 items-center"
        onLayout={(event) => setCols(Math.floor(event.nativeEvent.layout.width / RAIN_CELL))}
        style={{ height: ROWS * RAIN_CELL }}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {cols > 0 ? (
          <View
            className="overflow-hidden"
            style={{ width: cols * RAIN_CELL, height: ROWS * RAIN_CELL }}
          >
            <DotGrid cols={cols} rows={ROWS} color="#1b1a20" />
            <RainField drops={drops} cols={cols} rows={ROWS} color="#7fa3ff" look="dots" />
            {water > 0 ? (
              <View className="absolute bottom-0 left-0">
                <DotGrid cols={cols} rows={water} color="#3b6ef0" ground={ink.backgroundColor} />
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
      <View className="gap-2 px-4 pt-2.5 pb-3.5">
        <View className="flex-row items-center justify-between gap-3">
          <Text
            className="shrink"
            numberOfLines={1}
            style={{
              fontFamily: DOT_FONT_FAMILY,
              fontSize: 32,
              lineHeight: 36,
              color: "#f2f1ee",
            }}
          >
            {weather}
          </Text>
          {props.scope ? <ThreadCardScopeMenu scope={props.scope} /> : null}
        </View>
        <View className="flex-row flex-wrap justify-between gap-x-3">
          {counts.map((count) => (
            <View
              key={count.label}
              accessible
              accessibilityLabel={`${count.value} ${count.label}`}
              className="flex-row items-baseline gap-1.5"
            >
              <Text
                style={{
                  fontFamily: DOT_FONT_FAMILY,
                  fontSize: 23,
                  lineHeight: 26,
                  color: count.lit ? "#7fa3ff" : "#e5e5e5",
                }}
              >
                {String(count.value)}
              </Text>
              <Text
                className="uppercase"
                style={{
                  fontFamily: TE_FONT_FAMILIES.monoRegular,
                  fontSize: 10,
                  letterSpacing: 0.4,
                  color: count.lit ? "#9db6ff" : "#b2b2b2",
                }}
              >
                {count.label}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

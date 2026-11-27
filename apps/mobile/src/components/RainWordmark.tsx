import type { ColorValue } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { withUniwind } from "uniwind";

import { useAppearancePreferences } from "../features/settings/appearance/AppearancePreferencesProvider";

const ThemedPath = withUniwind(Path);

// RainCode: the web's "Rain." (apps/web/src/components/raincode/RainWordmark.tsx), Space Grotesk Bold
// outlined. Letters follow the colour; the full stop is monsoon blue, deeper on light.
const R_PATH =
  "M66 0V-700H370Q436 -700 485 -677Q534 -654 561 -612Q588 -570 588 -513V-501Q588 -438 558 -399Q528 -360 484 -342V-324Q524 -322 546 -296.5Q568 -271 568 -229V0H436V-210Q436 -234 423.5 -249Q411 -264 382 -264H198V0ZM198 -384H356Q403 -384 429.5 -409.5Q456 -435 456 -477V-487Q456 -529 430 -554.5Q404 -580 356 -580H198Z";
const AIN_PATH =
  "M801.7 14Q748.7 14 706.7 -4.5Q664.7 -23 640.2 -58.5Q615.7 -94 615.7 -145Q615.7 -196 640.2 -230.5Q664.7 -265 708.2 -282.5Q751.7 -300 807.7 -300H943.7V-328Q943.7 -363 921.7 -385.5Q899.7 -408 851.7 -408Q804.7 -408 781.7 -386.5Q758.7 -365 751.7 -331L635.7 -370Q647.7 -408 674.2 -439.5Q700.7 -471 745.2 -490.5Q789.7 -510 853.7 -510Q951.7 -510 1008.7 -461Q1065.7 -412 1065.7 -319V-134Q1065.7 -104 1093.7 -104H1133.7V0H1049.7Q1012.7 0 988.7 -18Q964.7 -36 964.7 -66V-67H945.7Q941.7 -55 927.7 -35.5Q913.7 -16 883.7 -1Q853.7 14 801.7 14ZM823.7 -88Q876.7 -88 910.2 -117.5Q943.7 -147 943.7 -196V-206H816.7Q781.7 -206 761.7 -191Q741.7 -176 741.7 -149Q741.7 -122 762.7 -105Q783.7 -88 823.7 -88ZM1171.3 0V-496H1297.3V0ZM1234.3 -554Q1200.3 -554 1176.8 -576Q1153.3 -598 1153.3 -634Q1153.3 -670 1176.8 -692Q1200.3 -714 1234.3 -714Q1269.3 -714 1292.3 -692Q1315.3 -670 1315.3 -634Q1315.3 -598 1292.3 -576Q1269.3 -554 1234.3 -554ZM1383 0V-496H1507V-431H1525Q1537 -457 1570 -480.5Q1603 -504 1670 -504Q1728 -504 1771.5 -477.5Q1815 -451 1839 -404.5Q1863 -358 1863 -296V0H1737V-286Q1737 -342 1709.5 -370Q1682 -398 1631 -398Q1573 -398 1541 -359.5Q1509 -321 1509 -252V0Z";

interface MarkProps {
  readonly height: number;
  readonly color?: ColorValue;
  readonly colorClassName?: string;
}

function useMonsoon() {
  return useAppearancePreferences().themeAppearance === "dark" ? "#3b6ef0" : "#2b5cd8";
}

export function RainWordmark(props: MarkProps) {
  const monsoon = useMonsoon();
  return (
    <Svg
      accessibilityLabel="RainCode"
      height={props.height}
      width={(props.height * 2325) / 736}
      viewBox="66 -714 2325 736"
    >
      <ThemedPath
        d={`${R_PATH}${AIN_PATH}`}
        color={props.color}
        colorClassName={props.colorClassName}
        fill="currentColor"
      />
      <Circle cx={2239} cy={-130} r={152} fill={monsoon} />
    </Svg>
  );
}

/** "R." for small square spots, the same R and full stop as the wordmark. */
export function RainMark(props: MarkProps) {
  const monsoon = useMonsoon();
  return (
    <Svg
      accessibilityLabel="RainCode"
      height={props.height}
      width={(props.height * 940) / 736}
      viewBox="66 -714 940 736"
    >
      <ThemedPath
        d={R_PATH}
        color={props.color}
        colorClassName={props.colorClassName}
        fill="currentColor"
      />
      <Circle cx={854} cy={-130} r={152} fill={monsoon} />
    </Svg>
  );
}

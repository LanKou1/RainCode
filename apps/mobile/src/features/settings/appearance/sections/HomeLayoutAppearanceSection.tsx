import { useAtomValue } from "@effect/atom-react";
import { msg, useGT, useMessages, type Msg } from "gt-react-native";
import { View } from "react-native";

import { ListChoiceRow } from "../../../../components/ui/ListChoiceRow";
import { HOME_LAYOUTS, type HomeLayout } from "../../../../lib/homeLayout";
import { homeLayoutAtom, saveMobilePreferences } from "../../../../state/preferences";
import { useAtomCommand } from "../../../../state/use-atom-command";
import { SettingsSection } from "../../components/SettingsSection";

const HOME_LAYOUT_COPY: Record<
  HomeLayout,
  { readonly label: string | Msg; readonly description: string | Msg }
> = {
  classic: {
    label: msg({ context: "home screen layout: the original one" })`Classic`,
    description: msg("Counts on top, then a card per project."),
  },
  umbrellas: {
    label: msg({ context: "home screen layout: each project drawn as an umbrella" })`Umbrellas`,
    description: msg(
      "Each project is an umbrella with a panel per thread. Rain lands on the ones working.",
    ),
  },
  window: {
    label: msg({ context: "home screen layout: a display with falling rain" })`Rain window`,
    description: msg("Rain gets heavier as more agents work. Finished threads raise the water."),
  },
  live: {
    label: msg({ context: "home screen layout: one running session shown large" })`Live key`,
    description: msg(
      "Your running session on a large card with its timer, or your last one at rest.",
    ),
  },
  tiles: {
    label: msg({ context: "home screen layout: projects as tiles" })`Project tiles`,
    description: msg("Your busiest project large, the rest as tiles, and today by the hour."),
  },
};

export function HomeLayoutAppearanceSection() {
  const gt = useGT();
  const m = useMessages();
  const selected = useAtomValue(homeLayoutAtom);
  const savePreferences = useAtomCommand(saveMobilePreferences);
  return (
    <SettingsSection title={gt`Home screen`}>
      <View accessibilityRole="radiogroup">
        {HOME_LAYOUTS.map((layout, index) => (
          <ListChoiceRow
            key={layout}
            label={m(HOME_LAYOUT_COPY[layout].label)}
            description={m(HOME_LAYOUT_COPY[layout].description)}
            selected={selected === layout}
            disabled={selected === null}
            separated={index > 0}
            onPress={() => void savePreferences({ homeLayout: layout })}
          />
        ))}
      </View>
    </SettingsSection>
  );
}

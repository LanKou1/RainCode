import { useGT } from "gt-react-native";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { ListChoiceRow as SettingsChoiceRow } from "../../../../components/ui/ListChoiceRow";
import { appIconNative, DARK_APP_ICON } from "../../../../native/appIcon";
import { SettingsSection } from "../../components/SettingsSection";

export function AppIconAppearanceSection() {
  const gt = useGT();
  // undefined until iOS reports which icon it shows; null is the primary icon.
  const [icon, setIcon] = useState<string | null | undefined>(undefined);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- reads the icon iOS currently shows
  useEffect(() => {
    void appIconNative?.get().then(setIcon);
  }, []);
  if (!appIconNative) return null;
  const native = appIconNative;
  const choose = (name: string | null) => {
    setIcon(name);
    native.set(name).catch(() => native.get().then(setIcon));
  };
  return (
    <SettingsSection title={gt("App icon")}>
      <View accessibilityRole="radiogroup">
        <SettingsChoiceRow
          label={gt("Light", { $context: "app icon on a white background" })}
          disabled={icon === undefined}
          selected={icon === null}
          onPress={() => choose(null)}
        />
        <SettingsChoiceRow
          label={gt("Dark", { $context: "app icon on a black background" })}
          disabled={icon === undefined}
          selected={icon === DARK_APP_ICON}
          onPress={() => choose(DARK_APP_ICON)}
          separated
        />
      </View>
    </SettingsSection>
  );
}

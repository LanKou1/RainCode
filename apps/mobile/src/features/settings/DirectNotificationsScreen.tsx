import { useAtomSet, useAtomValue } from "@effect/atom-react";
import * as Exit from "effect/Exit";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { useGT } from "gt-react-native";
import { useState } from "react";
import { Linking } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import * as Dialog from "../../components/ui/Dialog";
import { ScreenScrollView as ScrollView } from "../../components/ui/ScreenScrollView";
import { runtime } from "../../lib/runtime";
import { mobilePreferencesAtom, saveMobilePreferences } from "../../state/preferences";
import { useAtomCommand } from "../../state/use-atom-command";
import { type DirectPushStatus, registerDirectPush } from "../agent-awareness/directPush";
import { requestAgentNotificationPermission } from "../agent-awareness/notificationPermissions";
import { SettingsRow } from "./components/SettingsRow";
import { SettingsScreen } from "./components/SettingsScreen";
import { SettingsSection } from "./components/SettingsSection";
import { SettingsSwitchRow } from "./components/SettingsSwitchRow";
import { notificationStatusAtom } from "./notificationStatusAtom";

/** Notifications for a build whose computers alert it through Apple, without T3 Connect. */
export function DirectNotificationsScreen() {
  const gt = useGT();
  const insets = useSafeAreaInsets();
  const permission = useAtomValue(notificationStatusAtom);
  const setPermission = useAtomSet(notificationStatusAtom);
  const preferences = useAtomValue(mobilePreferencesAtom);
  const savePreferences = useAtomCommand(saveMobilePreferences);
  const [busy, setBusy] = useState(false);
  const enabled = permission === "enabled";

  const explain = (status: DirectPushStatus) => {
    const messages: Partial<Record<DirectPushStatus, string>> = {
      offline: gt`Connect to your computer, then try again.`,
      "missing-key": gt`Your computer has no Apple push key yet, so it can't send notifications.`,
      rejected: gt`Apple refused the notification. Check the Apple push key on your computer.`,
      failed: gt`Your computer didn't answer. It may need an update.`,
    };
    const message = messages[status];
    if (message) Dialog.alert(gt`Couldn't update notifications`, message);
  };

  const register = async (options?: { readonly sendTest: boolean }) => {
    setBusy(true);
    explain(await registerDirectPush(options));
    setBusy(false);
  };

  const openSystemSettings = (title: string, message: string) =>
    Dialog.alert(title, message, [
      { text: gt`Cancel`, style: "cancel" },
      { text: gt`Open Settings`, onPress: () => void Linking.openSettings() },
    ]);

  const handleEnabledChange = async (next: boolean) => {
    if (!next) {
      openSystemSettings(
        gt`Disable notifications`,
        gt`Open system Settings to disable notifications for ${{ product: "T3 Code" }}.`,
      );
      return;
    }
    const result = await runtime.runPromiseExit(requestAgentNotificationPermission);
    if (Exit.isSuccess(result) && result.value.type === "granted") {
      setPermission("enabled");
      await register({ sendTest: true });
      return;
    }
    openSystemSettings(
      gt`Notifications disabled`,
      gt`Notifications were denied for this app. Open Settings to enable them.`,
    );
  };

  return (
    <SettingsScreen title={gt`Notifications`}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        showsVerticalScrollIndicator={false}
        className="flex-1"
        contentContainerClassName="gap-6 px-5 pt-4"
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 18) + 18 }}
      >
        <SettingsSection title={gt`Agent activity`}>
          <SettingsSwitchRow
            icon="bell.badge"
            label={gt`Device Notifications`}
            subtitle={gt`When a thread finishes, fails, or needs you.`}
            disabled={permission === "checking" || busy}
            value={enabled}
            onValueChange={(next) => void handleEnabledChange(next)}
          />
          <SettingsSwitchRow
            icon="person.badge.clock"
            label={gt`Only when a thread needs you`}
            subtitle={gt`Approvals, questions and failures. Finished turns stay quiet.`}
            disabled={!enabled || busy || !AsyncResult.isSuccess(preferences)}
            value={
              AsyncResult.isSuccess(preferences) &&
              preferences.value.notificationsOnlyWhenNeeded === true
            }
            onValueChange={(notificationsOnlyWhenNeeded) =>
              void savePreferences({ notificationsOnlyWhenNeeded }).then((saved) =>
                saved._tag === "Success" ? register() : undefined,
              )
            }
          />
          <SettingsRow
            icon="bell.badge"
            label={gt`Send a test notification`}
            disabled={!enabled || busy}
            onPress={() => void register({ sendTest: true })}
          />
        </SettingsSection>
      </ScrollView>
    </SettingsScreen>
  );
}

import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { PushDeviceRegisterResult } from "@t3tools/contracts/pushDevice";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import * as Effect from "effect/Effect";
import * as Atom from "effect/reactivity/Atom";
import { Platform } from "react-native";

import { loadOrCreateAgentAwarenessDeviceId, loadPreferences } from "../../persistence/imperative";
import { appAtomRegistry } from "../../state/atom-registry";
import { environmentPresentations } from "../../state/presentation";
import { serverEnvironment } from "../../state/server";
import { hasCloudPublicConfig } from "../cloud/publicConfig";
import { supportsAgentAwarenessPush } from "./capabilities";

/**
 * An iPhone app built without T3 Connect has no relay to alert it, so each computer it is paired
 * with sends its alerts to Apple itself, using the app owner's own Apple key.
 */
export function usesDirectPush(): boolean {
  return Platform.OS === "ios" && !hasCloudPublicConfig() && supportsAgentAwarenessPush();
}

const connectedEnvironmentIdsAtom = Atom.make((get) =>
  [...get(environmentPresentations.presentationsAtom)]
    .filter(([, { connection }]) => connection.phase === "connected")
    .map(([environmentId]) => environmentId)
    .sort()
    .join("\n"),
).pipe(Atom.withLabel("mobile:direct-push:connected-environments"));

function connectedEnvironmentIds(): ReadonlyArray<EnvironmentId> {
  const joined = appAtomRegistry.get(connectedEnvironmentIdsAtom);
  return joined === "" ? [] : (joined.split("\n") as ReadonlyArray<string> as EnvironmentId[]);
}

export type DirectPushStatus = PushDeviceRegisterResult["status"] | "offline" | "failed";

async function readTarget() {
  const { granted } = await Notifications.getPermissionsAsync();
  if (!granted) return null;
  const { bundleIdentifier, appleTeamId } = Constants.expoConfig?.ios ?? {};
  if (!bundleIdentifier || !appleTeamId) throw new Error("This build has no Apple identity.");
  const [token, preferences] = await Promise.all([
    Notifications.getDevicePushTokenAsync(),
    loadPreferences(),
  ]);
  return {
    pushToken: String(token.data),
    bundleId: bundleIdentifier,
    teamId: appleTeamId,
    onlyWhenNeeded: preferences.notificationsOnlyWhenNeeded === true,
  };
}

/** Tells every connected computer where and when to alert this phone, and returns the worst answer. */
export async function registerDirectPush(
  options: { readonly sendTest?: boolean } = {},
): Promise<DirectPushStatus> {
  const environmentIds = connectedEnvironmentIds();
  if (environmentIds.length === 0) return "offline";
  try {
    const [target, deviceId] = await Promise.all([
      readTarget(),
      loadOrCreateAgentAwarenessDeviceId(),
    ]);
    const statuses = await Effect.runPromise(
      Effect.forEach(
        environmentIds,
        (environmentId) =>
          serverEnvironment.registerPushDevice
            .run(appAtomRegistry, {
              environmentId,
              input: { deviceId, target, ...(options.sendTest ? { sendTest: true } : {}) },
            })
            .pipe(
              Effect.map((result): DirectPushStatus => result.status),
              Effect.tapError((error) =>
                Effect.logWarning("Could not register for notifications.", error),
              ),
              Effect.orElseSucceed((): DirectPushStatus => "failed"),
            ),
        { concurrency: "unbounded" },
      ),
    );
    return statuses.find((status) => status !== "ready") ?? "ready";
  } catch (error) {
    console.warn("[notifications] direct registration failed", error);
    return "failed";
  }
}

/** Registers whenever a computer connects, so a replaced token or a new pairing is picked up. */
export function installDirectPush(): () => void {
  if (!usesDirectPush()) return () => {};
  return appAtomRegistry.subscribe(connectedEnvironmentIdsAtom, () => void registerDirectPush(), {
    immediate: true,
  });
}

// oxlint-disable effecttsgo/node-builtin-import -- Apple accepts HTTP/2 only, which the server's HTTP client turns off, and Effect's Crypto has no ES256 signing.
import * as NodeCrypto from "node:crypto";
import * as NodeHttp2 from "node:http2";

import { AuthSessionId } from "@t3tools/contracts/baseSchemas";
import {
  PushDeviceError,
  type PushDeviceRegisterInput,
  type PushDeviceRegisterResult,
  PushDeviceTarget,
} from "@t3tools/contracts/pushDevice";
import type { RelayAgentActivityState } from "@t3tools/contracts/relay";
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as Semaphore from "effect/Semaphore";

import * as ServerSecretStore from "../auth/ServerSecretStore.ts";
import * as SessionStore from "../auth/SessionStore.ts";

/** JSON `{ keyId, privateKey }` from an APNs key the app's owner made in their Apple account. */
export const APNS_AUTH_KEY_SECRET = "apns-auth-key";
const DEVICES_SECRET = "direct-push-devices";

// An app installed from Xcode has a sandbox token, one from TestFlight or the App Store a production one.
const APNS_ORIGINS = ["https://api.push.apple.com", "https://api.sandbox.push.apple.com"] as const;
// Apple refuses a token older than an hour, and refuses new ones made too often.
const PROVIDER_TOKEN_REUSE_SECONDS = 45 * 60;
const MAX_TEXT_LENGTH = 120;

const AuthKeyJson = Schema.fromJsonString(
  Schema.Struct({ keyId: Schema.String, privateKey: Schema.String }),
);
const Device = Schema.Struct({
  ...PushDeviceTarget.fields,
  deviceId: Schema.String,
  sessionId: AuthSessionId,
});
type Device = typeof Device.Type;
const DevicesJson = Schema.fromJsonString(Schema.Array(Device));
const decodeAuthKey = Schema.decodeUnknownOption(AuthKeyJson);
const decodeDevices = Schema.decodeUnknownOption(DevicesJson);
const encodeDevices = Schema.encodeEffect(DevicesJson);
const encodeJson = Schema.encodeSync(Schema.fromJsonString(Schema.Unknown));
const decodeReason = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Struct({ reason: Schema.String })),
);

/** A failure worth another try. A refusal Apple would repeat is logged instead. */
export class DirectPushDeliveryError extends Schema.TaggedError<DirectPushDeliveryError>()(
  "DirectPushDeliveryError",
  { reason: Schema.String, cause: Schema.optional(Schema.Defect()) },
) {
  override get message(): string {
    return `Apple did not take the alert: ${this.reason}.`;
  }
}

export class DirectPush extends Context.Service<
  DirectPush,
  {
    /** True once there is an Apple key and a device to alert. */
    readonly active: Effect.Effect<boolean>;
    readonly register: (
      input: PushDeviceRegisterInput,
      sessionId: AuthSessionId,
    ) => Effect.Effect<PushDeviceRegisterResult, PushDeviceError>;
    /** Alerts each device once per `alertId`; states that need nobody are ignored. */
    readonly notify: (
      state: RelayAgentActivityState,
      alertId: string | null,
    ) => Effect.Effect<void, DirectPushDeliveryError>;
  }
>()("t3/relay/DirectPush") {}

interface Alert {
  readonly title: string;
  readonly body: string;
  readonly target?: Pick<RelayAgentActivityState, "environmentId" | "threadId" | "deepLink">;
}

function clip(text: string): string {
  const characters = Array.from(text.trim());
  return characters.length <= MAX_TEXT_LENGTH
    ? characters.join("")
    : `${characters.slice(0, MAX_TEXT_LENGTH - 1).join("")}…`;
}

const post = (origin: string, path: string, headers: Record<string, string>, body: string) =>
  Effect.callback<{ readonly status: number; readonly body: string }, DirectPushDeliveryError>(
    (resume) => {
      const client = NodeHttp2.connect(origin);
      const fail = (cause: Error) => {
        client.destroy();
        resume(Effect.fail(new DirectPushDeliveryError({ reason: cause.message, cause })));
      };
      client.on("error", fail);
      const request = client.request({ ":method": "POST", ":path": path, ...headers });
      let status = 0;
      let received = "";
      request.setEncoding("utf8");
      request.on("response", (response) => {
        status = Number(response[":status"]);
      });
      request.on("data", (chunk: string) => {
        received += chunk;
      });
      request.on("error", fail);
      request.on("end", () => {
        client.close();
        resume(Effect.succeed({ status, body: received }));
      });
      request.end(body);
      return Effect.sync(() => client.destroy());
    },
  ).pipe(
    Effect.timeoutOrElse({
      duration: "10 seconds",
      orElse: () => Effect.fail(new DirectPushDeliveryError({ reason: "timed out" })),
    }),
  );

export const make = Effect.fn("DirectPush.make")(function* (
  origins: ReadonlyArray<string> = APNS_ORIGINS,
) {
  const secrets = yield* ServerSecretStore.ServerSecretStore;
  const sessions = yield* SessionStore.SessionStore;
  const startedAt = yield* Clock.currentTimeMillis;
  const devicesLock = yield* Semaphore.make(1);
  const providerTokens = new Map<string, { readonly jwt: string; readonly issuedAt: number }>();
  const originByPushToken = new Map<string, string>();
  const lastAlert = new Map<string, string>();

  const readSecret = (name: string) =>
    secrets.get(name).pipe(
      Effect.map(Option.map((bytes) => new TextDecoder().decode(bytes))),
      Effect.catch((error) =>
        Effect.logWarning("could not read a phone alert secret", { name, error }).pipe(
          Effect.as(Option.none<string>()),
        ),
      ),
    );
  const readAuthKey = readSecret(APNS_AUTH_KEY_SECRET).pipe(
    Effect.map(Option.flatMap(decodeAuthKey)),
  );
  const readDevices = readSecret(DEVICES_SECRET).pipe(
    Effect.map(Option.flatMap(decodeDevices)),
    Effect.map(Option.getOrElse((): ReadonlyArray<Device> => [])),
  );
  const updateDevices = (update: (devices: ReadonlyArray<Device>) => ReadonlyArray<Device>) =>
    devicesLock.withPermit(
      Effect.gen(function* () {
        const json = yield* encodeDevices(update(yield* readDevices));
        yield* secrets.set(DEVICES_SECRET, new TextEncoder().encode(json));
      }),
    );

  const providerToken = Effect.fnUntraced(function* (key: typeof AuthKeyJson.Type, teamId: string) {
    const now = Math.floor((yield* Clock.currentTimeMillis) / 1_000);
    const cacheKey = `${teamId}:${key.keyId}:${key.privateKey}`;
    const cached = providerTokens.get(cacheKey);
    if (cached !== undefined && now - cached.issuedAt < PROVIDER_TOKEN_REUSE_SECONDS) {
      return cached.jwt;
    }
    return yield* Effect.try({
      try: () => {
        const encode = (value: unknown) => Buffer.from(encodeJson(value)).toString("base64url");
        const unsigned = `${encode({ alg: "ES256", kid: key.keyId })}.${encode({ iss: teamId, iat: now })}`;
        const signature = NodeCrypto.sign("sha256", Buffer.from(unsigned), {
          key: key.privateKey,
          dsaEncoding: "ieee-p1363",
        });
        const jwt = `${unsigned}.${signature.toString("base64url")}`;
        providerTokens.set(cacheKey, { jwt, issuedAt: now });
        return jwt;
      },
      catch: () => "InvalidAuthKey" as const,
    });
  });

  /** Null when Apple took the alert, otherwise its reason for refusing. */
  const send = Effect.fn("DirectPush.send")(function* (device: Device, alert: Alert) {
    const key = yield* readAuthKey;
    if (Option.isNone(key)) return "MissingAuthKey";
    const jwt = yield* providerToken(key.value, device.teamId).pipe(Effect.option);
    if (Option.isNone(jwt)) return "InvalidAuthKey";
    const threadId = alert.target?.threadId;
    const body = encodeJson({
      aps: {
        alert: { title: clip(alert.title), body: clip(alert.body) },
        sound: "default",
        ...(threadId === undefined ? {} : { "thread-id": threadId }),
      },
      // Expo on iOS reads a remote alert's data from `body`.
      ...(alert.target === undefined ? {} : { body: alert.target }),
    });
    const headers = {
      authorization: `bearer ${jwt.value}`,
      "apns-push-type": "alert",
      "apns-priority": "10",
      "apns-topic": device.bundleId,
      // A thread's newer alert replaces its older one. Apple allows 64 bytes.
      ...(threadId === undefined || Buffer.byteLength(threadId) > 64
        ? {}
        : { "apns-collapse-id": threadId }),
    };
    const known = originByPushToken.get(device.pushToken);
    let reason = "";
    for (const origin of known === undefined ? origins : [known]) {
      const response = yield* post(origin, `/3/device/${device.pushToken}`, headers, body);
      if (response.status === 200) {
        originByPushToken.set(device.pushToken, origin);
        return null;
      }
      reason = Option.match(decodeReason(response.body), {
        onNone: () => `HTTP ${response.status}`,
        onSome: (error) => error.reason,
      });
      if (response.status === 429 || response.status >= 500) {
        return yield* new DirectPushDeliveryError({ reason });
      }
      // These name the wrong Apple service for this app or key, so the other one may take it.
      if (reason !== "BadDeviceToken" && reason !== "BadEnvironmentKeyInToken") break;
    }
    if (reason === "Unregistered" || reason === "BadDeviceToken") {
      originByPushToken.delete(device.pushToken);
      yield* updateDevices((devices) =>
        devices.filter((candidate) => candidate.pushToken !== device.pushToken),
      ).pipe(Effect.ignore);
    }
    yield* Effect.logWarning("Apple refused a phone alert", { deviceId: device.deviceId, reason });
    return reason;
  });

  const active = Effect.gen(function* () {
    return (yield* readDevices).length > 0 && Option.isSome(yield* readAuthKey);
  });

  const register: DirectPush["Service"]["register"] = Effect.fn("DirectPush.register")(
    function* (input, sessionId) {
      const { deviceId, target } = input;
      const device = target === null ? null : { ...target, deviceId, sessionId };
      yield* updateDevices((devices) => [
        ...devices.filter(
          (candidate) =>
            candidate.deviceId !== deviceId && candidate.pushToken !== target?.pushToken,
        ),
        ...(device === null ? [] : [device]),
      ]).pipe(
        Effect.mapError(
          (cause) => new PushDeviceError({ message: "Could not save this device.", cause }),
        ),
      );
      if (device === null) return { status: "off" };
      if (Option.isNone(yield* readAuthKey)) return { status: "missing-key" };
      if (input.sendTest !== true) return { status: "ready" };
      const refused = yield* send(device, {
        title: "Notifications are on",
        body: "You'll hear when a thread finishes or needs you.",
      }).pipe(
        Effect.mapError((error) => new PushDeviceError({ message: error.message, cause: error })),
      );
      return { status: refused === null ? "ready" : "rejected" };
    },
  );

  const notify: DirectPush["Service"]["notify"] = Effect.fn("DirectPush.notify")(
    function* (state, alertId) {
      const waiting = state.phase === "waiting_for_approval" || state.phase === "waiting_for_input";
      if (!waiting && state.phase !== "completed" && state.phase !== "failed") return;
      // A restart publishes the waits it finds, which already alerted.
      const updatedAt = Option.map(DateTime.make(state.updatedAt), DateTime.toEpochMillis);
      if (waiting && Option.isSome(updatedAt) && updatedAt.value < startedAt) return;
      const devices = yield* readDevices;
      if (devices.length === 0) return;
      const activeSessions = yield* sessions.listActive().pipe(
        Effect.map((active) => new Set(active.map((session) => session.sessionId))),
        Effect.mapError(
          (cause) => new DirectPushDeliveryError({ reason: "could not read sessions", cause }),
        ),
      );
      const alertKey = `${state.phase}:${alertId ?? state.updatedAt}`;
      yield* Effect.forEach(
        // A device that was removed or whose pairing ran out must not keep receiving titles.
        devices.filter(
          (device) =>
            activeSessions.has(device.sessionId) &&
            !(device.onlyWhenNeeded && state.phase === "completed"),
        ),
        (device) => {
          const deliveryKey = `${device.deviceId}\n${state.threadId}`;
          if (lastAlert.get(deliveryKey) === alertKey) return Effect.void;
          return send(device, {
            title: state.threadTitle,
            body: `${state.headline} · ${state.projectTitle}`,
            target: {
              environmentId: state.environmentId,
              threadId: state.threadId,
              deepLink: state.deepLink,
            },
          }).pipe(Effect.map(() => void lastAlert.set(deliveryKey, alertKey)));
        },
        { discard: true },
      );
    },
  );

  return DirectPush.of({ active, register, notify });
});

export const layer = Layer.effect(DirectPush, make());

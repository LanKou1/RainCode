import * as Schema from "effect/Schema";

import { TrimmedNonEmptyString } from "./baseSchemas.ts";

/** An iPhone app signed by its owner, which this environment alerts through Apple directly. */
export const PushDeviceTarget = Schema.Struct({
  // Hex only: the token becomes part of the Apple request path.
  pushToken: Schema.String.check(Schema.isPattern(/^[0-9a-fA-F]{32,256}$/)),
  bundleId: Schema.String.check(Schema.isPattern(/^[A-Za-z0-9.-]{1,155}$/)),
  teamId: Schema.String.check(Schema.isPattern(/^[A-Z0-9]{10}$/)),
  onlyWhenNeeded: Schema.Boolean,
});
export type PushDeviceTarget = typeof PushDeviceTarget.Type;

export const PushDeviceRegisterInput = Schema.Struct({
  deviceId: TrimmedNonEmptyString.check(Schema.isMaxLength(200)),
  /** Null stops alerts to this device. */
  target: Schema.NullOr(PushDeviceTarget),
  /** Send one alert now, so turning alerts on proves they arrive. */
  sendTest: Schema.optionalKey(Schema.Boolean),
});
export type PushDeviceRegisterInput = typeof PushDeviceRegisterInput.Type;

export const PushDeviceRegisterResult = Schema.Struct({
  /** `rejected` means Apple refused the test alert. */
  status: Schema.Literals(["off", "ready", "missing-key", "rejected"]),
});
export type PushDeviceRegisterResult = typeof PushDeviceRegisterResult.Type;

export class PushDeviceError extends Schema.TaggedError<PushDeviceError>()("PushDeviceError", {
  message: Schema.String,
  cause: Schema.optional(Schema.Defect()),
}) {}

// oxlint-disable effecttsgo/node-builtin-import -- stands in for Apple's HTTP/2 service and checks its token signature.
import * as NodeCrypto from "node:crypto";
import * as NodeHttp2 from "node:http2";
import type * as NodeNet from "node:net";

import { assert, it } from "@effect/vitest";
import { AuthSessionId, EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { RelayAgentActivityState } from "@t3tools/contracts/relay";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import * as ServerSecretStore from "../auth/ServerSecretStore.ts";
import * as SessionStore from "../auth/SessionStore.ts";
import * as DirectPush from "./DirectPush.ts";

const PHONE_SESSION = AuthSessionId.make("phone-session");
const TOKEN = "ab".repeat(32);
const encodeJson = Schema.encodeSync(Schema.fromJsonString(Schema.Unknown));
const decodeJson = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Unknown));

const { privateKey, publicKey } = NodeCrypto.generateKeyPairSync("ec", {
  namedCurve: "P-256",
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});

interface Received {
  readonly path: string;
  readonly headers: NodeHttp2.IncomingHttpHeaders;
  readonly payload: unknown;
}

const appleServer = (respond: () => { readonly status: number; readonly reason?: string }) =>
  Effect.acquireRelease(
    Effect.promise(async () => {
      const received: Received[] = [];
      const server = NodeHttp2.createServer();
      server.on("stream", (stream, headers) => {
        let body = "";
        stream.setEncoding("utf8");
        stream.on("data", (chunk: string) => {
          body += chunk;
        });
        stream.on("end", () => {
          received.push({ path: String(headers[":path"]), headers, payload: decodeJson(body) });
          const { status, reason } = respond();
          stream.respond({ ":status": status });
          stream.end(reason === undefined ? "" : encodeJson({ reason }));
        });
      });
      await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
      const { port } = server.address() as NodeNet.AddressInfo;
      return { server, received, origin: `http://127.0.0.1:${port}` };
    }),
    ({ server }) => Effect.sync(() => server.close()),
  );

const makePush = Effect.fnUntraced(function* (origins: ReadonlyArray<string>) {
  const stored = new Map<string, Uint8Array>([
    [
      DirectPush.APNS_AUTH_KEY_SECRET,
      new TextEncoder().encode(encodeJson({ keyId: "KEY1234567", privateKey })),
    ],
  ]);
  const activeSessions = new Set<string>([PHONE_SESSION]);
  const push = yield* DirectPush.make(origins).pipe(
    Effect.provideService(ServerSecretStore.ServerSecretStore, {
      get: (name: string) => Effect.sync(() => Option.fromUndefinedOr(stored.get(name))),
      set: (name: string, value: Uint8Array) => Effect.sync(() => void stored.set(name, value)),
    } as unknown as ServerSecretStore.ServerSecretStore["Service"]),
    Effect.provideService(SessionStore.SessionStore, {
      listActive: () => Effect.sync(() => [...activeSessions].map((sessionId) => ({ sessionId }))),
    } as unknown as SessionStore.SessionStore["Service"]),
  );
  const register = (onlyWhenNeeded = false, sendTest = false) =>
    push.register(
      {
        deviceId: "phone",
        target: {
          pushToken: TOKEN,
          bundleId: "com.example.app",
          teamId: "TEAM123456",
          onlyWhenNeeded,
        },
        sendTest,
      },
      PHONE_SESSION,
    );
  return { push, register, stored, activeSessions };
});

const state = (
  phase: RelayAgentActivityState["phase"],
  headline: string,
): RelayAgentActivityState => ({
  environmentId: EnvironmentId.make("env"),
  threadId: ThreadId.make("thread-1"),
  projectTitle: "RainCode",
  threadTitle: "Fix the rain",
  phase,
  headline,
  modelTitle: "model",
  updatedAt: "2100-01-01T00:00:00.000Z",
  deepLink: "/threads/env/thread-1",
});

it.live("alerts the phone once per finish or request, signed with the owner's key", () =>
  Effect.gen(function* () {
    const apple = yield* appleServer(() => ({ status: 200 }));
    const { push, register } = yield* makePush([apple.origin]);
    assert.isFalse(yield* push.active);
    assert.deepStrictEqual(yield* register(), { status: "ready" });
    assert.isTrue(yield* push.active);

    yield* push.notify(state("running", "Agent is working"), "run-1");
    yield* push.notify(state("waiting_for_approval", "Approval needed"), "request-1");
    yield* push.notify(state("waiting_for_approval", "Approval needed"), "request-1");
    yield* push.notify(state("waiting_for_approval", "Approval needed"), "request-2");
    yield* push.notify(state("completed", "Agent finished"), "run-1");

    assert.lengthOf(apple.received, 3);
    const first = apple.received[0]!;
    assert.strictEqual(first.path, `/3/device/${TOKEN}`);
    assert.strictEqual(first.headers["apns-topic"], "com.example.app");
    assert.deepStrictEqual(first.payload, {
      aps: {
        alert: { title: "Fix the rain", body: "Approval needed · RainCode" },
        sound: "default",
        "thread-id": "thread-1",
      },
      body: { environmentId: "env", threadId: "thread-1", deepLink: "/threads/env/thread-1" },
    });
    const [header = "", claims = "", signature = ""] = String(first.headers.authorization)
      .replace("bearer ", "")
      .split(".");
    assert.isTrue(
      NodeCrypto.verify(
        "sha256",
        Buffer.from(`${header}.${claims}`),
        { key: publicKey, dsaEncoding: "ieee-p1363" },
        Buffer.from(signature, "base64url"),
      ),
    );
  }).pipe(Effect.scoped),
);

it.live("finds the Apple service that knows the app, and honors the phone's choices", () =>
  Effect.gen(function* () {
    const production = yield* appleServer(() => ({ status: 400, reason: "BadDeviceToken" }));
    const sandbox = yield* appleServer(() => ({ status: 200 }));
    const { push, register, activeSessions } = yield* makePush([production.origin, sandbox.origin]);
    assert.deepStrictEqual(yield* register(true, true), { status: "ready" });
    yield* push.notify(state("completed", "Agent finished"), "run-1");
    assert.lengthOf(sandbox.received, 1);
    yield* push.notify(state("failed", "Agent failed"), "run-2");
    assert.lengthOf(sandbox.received, 2);
    assert.lengthOf(production.received, 1);

    activeSessions.clear();
    yield* push.notify(state("failed", "Agent failed"), "run-3");
    assert.lengthOf(sandbox.received, 2);
  }).pipe(Effect.scoped),
);

it.live("retries an Apple outage, and forgets a phone that removed the app", () =>
  Effect.gen(function* () {
    let answer: { readonly status: number; readonly reason?: string } = { status: 503 };
    const apple = yield* appleServer(() => answer);
    const { push, register } = yield* makePush([apple.origin]);
    yield* register();
    const finished = push.notify(state("completed", "Agent finished"), "run-1");
    assert.strictEqual((yield* Effect.flip(finished))._tag, "DirectPushDeliveryError");
    answer = { status: 410, reason: "Unregistered" };
    yield* finished;
    assert.lengthOf(apple.received, 2);
    assert.isFalse(yield* push.active);
  }).pipe(Effect.scoped),
);

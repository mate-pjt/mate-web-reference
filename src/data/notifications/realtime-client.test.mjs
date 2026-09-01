import assert from "node:assert/strict";
import test from "node:test";

import { ReconnectionTimeMode } from "@stomp/stompjs";

import {
  accountNotificationWebSocketUrl,
  connectAccountNotificationRealtime,
} from "./realtime-client.ts";

test("Backend HTTP base URL becomes the native notification WebSocket endpoint", () => {
  assert.equal(
    accountNotificationWebSocketUrl("http://localhost:8080"),
    "ws://localhost:8080/ws/v1/notifications",
  );
  assert.equal(
    accountNotificationWebSocketUrl("https://api.mate.example/base/"),
    "wss://api.mate.example/base/ws/v1/notifications",
  );
  assert.throws(() => accountNotificationWebSocketUrl("ftp://api.mate.example"), /PROTOCOL_UNSUPPORTED/);
});

test("STOMP connection authenticates in CONNECT, subscribes only to the user queue and refreshes retries", async () => {
  let config;
  let subscription;
  let activated = 0;
  let deactivationOptions;
  let refreshed = 0;
  let connected = 0;
  let changed = 0;

  const fakeClient = {
    connectHeaders: {},
    activate() { activated += 1; },
    deactivate(options) {
      deactivationOptions = options;
      return Promise.resolve();
    },
    subscribe(destination, callback) {
      subscription = { destination, callback };
      return { id: "notification", unsubscribe() {} };
    },
  };

  const connection = connectAccountNotificationRealtime({
    initialAccessToken: "initial-token",
    resolveReconnectAccessToken: async () => {
      refreshed += 1;
      return "refreshed-token";
    },
    onConnected: () => { connected += 1; },
    onNotificationChanged: () => { changed += 1; },
  }, (clientConfig) => {
    config = clientConfig;
    return fakeClient;
  });

  assert.equal(activated, 1);
  assert.equal(config.brokerURL, "ws://localhost:8080/ws/v1/notifications");
  assert.equal(config.reconnectDelay, 1_000);
  assert.equal(config.maxReconnectDelay, 30_000);
  assert.equal(config.reconnectTimeMode, ReconnectionTimeMode.EXPONENTIAL);
  assert.equal(config.debug("must-not-log-a-token"), undefined);

  await config.beforeConnect(fakeClient);
  assert.equal(fakeClient.connectHeaders.Authorization, "Bearer initial-token");
  assert.equal(refreshed, 0);

  await config.beforeConnect(fakeClient);
  assert.equal(fakeClient.connectHeaders.Authorization, "Bearer refreshed-token");
  assert.equal(refreshed, 1);

  config.onConnect();
  assert.equal(connected, 1);
  assert.equal(subscription.destination, "/user/queue/notification-changes");

  subscription.callback({ body: '{"type":"NOTIFICATION_CHANGED"}' });
  subscription.callback({ body: '{"type":"OTHER"}' });
  subscription.callback({ body: "not-json" });
  assert.equal(changed, 1);

  await connection.deactivate();
  assert.deepEqual(deactivationOptions, { force: true });
});

test("failed token refresh keeps the last token so a later bounded retry can recover", async () => {
  let config;
  const fakeClient = {
    connectHeaders: {},
    activate() {},
    deactivate() { return Promise.resolve(); },
    subscribe() { return { id: "notification", unsubscribe() {} }; },
  };
  connectAccountNotificationRealtime({
    initialAccessToken: "last-valid-token",
    resolveReconnectAccessToken: async () => { throw new Error("network unavailable"); },
    onConnected() {},
    onNotificationChanged() {},
  }, (clientConfig) => {
    config = clientConfig;
    return fakeClient;
  });

  await config.beforeConnect(fakeClient);
  await config.beforeConnect(fakeClient);
  assert.equal(fakeClient.connectHeaders.Authorization, "Bearer last-valid-token");
});

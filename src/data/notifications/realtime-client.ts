import {
  Client,
  ReconnectionTimeMode,
  type IMessage,
  type StompConfig,
} from "@stomp/stompjs";

import type { AccountNotificationChangedSignal } from "./api-types";

const DEFAULT_API_BASE_URL = "http://localhost:8080";
const WEBSOCKET_PATH = "/ws/v1/notifications";
const SUBSCRIPTION_DESTINATION = "/user/queue/notification-changes";
const INITIAL_RECONNECT_DELAY_MS = 1_000;
const MAX_RECONNECT_DELAY_MS = 30_000;

type NotificationRealtimeConnectionOptions = {
  readonly initialAccessToken: string;
  readonly resolveReconnectAccessToken: () => Promise<string>;
  readonly onConnected: () => void;
  readonly onNotificationChanged: () => void;
};

type StompClientFactory = (config: StompConfig) => Client;

export type NotificationRealtimeConnection = {
  deactivate: () => Promise<void>;
};

/**
 * 인증 계정용 STOMP 연결 하나를 시작하고 고정 user queue의 변경 신호만 전달한다.
 *
 * 재연결 때마다 refresh cookie로 받은 새 access token을 CONNECT header에 넣되, refresh가 일시 실패하면 마지막 token으로
 * 연결을 시도하고 다음 bounded reconnect에서 다시 수렴한다. token과 frame 원문은 debug log에 남기지 않는다.
 *
 * @param options access token 공급자와 연결·변경 신호 callback
 * @param createClient 테스트에서 transport를 대체할 수 있는 STOMP client factory
 * @returns 로그아웃·계정 전환 때 재연결 timer와 socket을 함께 종료하는 handle
 */
export function connectAccountNotificationRealtime(
  options: NotificationRealtimeConnectionOptions,
  createClient: StompClientFactory = (config) => new Client(config),
): NotificationRealtimeConnection {
  let connectionAttempt = 0;
  let latestAccessToken = options.initialAccessToken;

  const client = createClient({
    brokerURL: accountNotificationWebSocketUrl(),
    connectionTimeout: 10_000,
    reconnectDelay: INITIAL_RECONNECT_DELAY_MS,
    maxReconnectDelay: MAX_RECONNECT_DELAY_MS,
    reconnectTimeMode: ReconnectionTimeMode.EXPONENTIAL,
    heartbeatIncoming: 10_000,
    heartbeatOutgoing: 10_000,
    discardWebsocketOnCommFailure: true,
    debug: () => undefined,
    beforeConnect: async (connectingClient) => {
      if (connectionAttempt > 0) {
        latestAccessToken = await options.resolveReconnectAccessToken().catch(() => latestAccessToken);
      }
      connectionAttempt += 1;
      connectingClient.connectHeaders = {
        Authorization: `Bearer ${latestAccessToken}`,
      };
    },
    onConnect: () => {
      client.subscribe(SUBSCRIPTION_DESTINATION, (message) => {
        if (isAccountNotificationChangedSignal(message)) {
          options.onNotificationChanged();
        }
      });
      options.onConnected();
    },
  });

  client.activate();

  return {
    deactivate: () => client.deactivate({ force: true }),
  };
}

/** HTTP(S) Backend base URL을 같은 host의 native WebSocket endpoint URL로 변환한다. */
export function accountNotificationWebSocketUrl(
  apiBaseUrl = process.env.NEXT_PUBLIC_MATE_API_BASE_URL ?? DEFAULT_API_BASE_URL,
): string {
  const url = new URL(apiBaseUrl);
  if (url.protocol === "http:") url.protocol = "ws:";
  else if (url.protocol === "https:") url.protocol = "wss:";
  else throw new Error("MATE_API_BASE_URL_PROTOCOL_UNSUPPORTED");

  url.pathname = `${url.pathname.replace(/\/$/, "")}${WEBSOCKET_PATH}`;
  url.search = "";
  url.hash = "";
  return url.toString();
}

function isAccountNotificationChangedSignal(message: IMessage): boolean {
  try {
    const signal = JSON.parse(message.body) as Partial<AccountNotificationChangedSignal> | null;
    return signal?.type === "NOTIFICATION_CHANGED";
  } catch {
    return false;
  }
}

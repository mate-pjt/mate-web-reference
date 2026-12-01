import { authenticatedFetch, hasAttemptedSessionRecovery } from "../auth/authenticated-fetch.ts";
import type { BidApiCommonResponse } from "./api-types";

const DEFAULT_API_BASE_URL = "http://localhost:8080";

export type BidApiErrorKind =
  | "NETWORK"
  | "HTTP"
  | "API"
  | "MALFORMED_RESPONSE";

export class BidApiError extends Error {
  readonly kind: BidApiErrorKind;
  readonly sessionRecoveryAttempted?: boolean;
  readonly status?: number;
  readonly code?: string;

  constructor(
    kind: BidApiErrorKind,
    message: string,
    options?: { readonly status?: number; readonly code?: string; readonly cause?: unknown; readonly sessionRecoveryAttempted?: boolean },
  ) {
    super(message, { cause: options?.cause });
    this.name = "BidApiError";
    this.kind = kind;
    this.sessionRecoveryAttempted = options?.sessionRecoveryAttempted;
    this.status = options?.status;
    this.code = options?.code;
  }
}

export async function fetchBidApiData(
  path: string,
  init?: RequestInit,
): Promise<unknown> {
  let response: Response;
  try {
    response = await authenticatedFetch(buildBidApiUrl(path), {
      ...init,
      cache: "no-store",
      headers: {
        Accept: "application/json",
        ...init?.headers,
      },
    });
  } catch (error) {
    throw new BidApiError("NETWORK", "Bid API request failed", { cause: error });
  }

  let body: BidApiCommonResponse<unknown>;
  try {
    body = (await response.json()) as BidApiCommonResponse<unknown>;
  } catch (error) {
    throw new BidApiError("MALFORMED_RESPONSE", "Bid API did not return JSON", {
      status: response.status,
      cause: error,
    });
  }

  if (!isCommonResponse(body)) {
    throw new BidApiError("MALFORMED_RESPONSE", "Bid API envelope is invalid", {
      status: response.status,
    });
  }
  if (!response.ok) {
    throw new BidApiError("HTTP", body.message ?? `Bid API returned HTTP ${response.status}`, {
      status: response.status,
      code: body.code,
      sessionRecoveryAttempted: hasAttemptedSessionRecovery(response),
    });
  }
  if (!body.isSuccess) {
    throw new BidApiError("API", body.message ?? "Bid API reported a failure", {
      status: response.status,
      code: body.code,
      sessionRecoveryAttempted: hasAttemptedSessionRecovery(response),
    });
  }
  if (body.data === undefined) {
    throw new BidApiError("MALFORMED_RESPONSE", "Bid API success response is missing data", {
      status: response.status,
    });
  }
  return body.data;
}

export function buildBidApiUrl(path: string): string {
  const baseUrl = process.env.NEXT_PUBLIC_MATE_API_BASE_URL ?? DEFAULT_API_BASE_URL;
  return `${baseUrl.replace(/\/$/, "")}${path}`;
}

function isCommonResponse(value: unknown): value is BidApiCommonResponse<unknown> {
  return typeof value === "object" && value !== null && "isSuccess" in value &&
    typeof value.isSuccess === "boolean";
}

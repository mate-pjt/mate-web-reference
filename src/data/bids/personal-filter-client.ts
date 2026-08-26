import type {
  PersonalBidNoticeFilterSnapshot,
  PersonalBidNoticeFilterValues,
} from "./contracts";
import { fetchBidApiData } from "./api-client.ts";
import { mapPersonalBidNoticeFilterResponse } from "./api-mapper.ts";

const CURRENT_FILTER_PATH = "/api/v1/bid-notice-filters/current";

export function getPersonalBidNoticeFilter(
  accessToken: string,
  signal?: AbortSignal,
): Promise<PersonalBidNoticeFilterSnapshot> {
  return requestPersonalFilter(accessToken, CURRENT_FILTER_PATH, { signal });
}

export function savePersonalBidNoticeFilter(
  accessToken: string,
  expectedVersion: number | null,
  filter: PersonalBidNoticeFilterValues,
  signal?: AbortSignal,
): Promise<PersonalBidNoticeFilterSnapshot> {
  return requestPersonalFilter(accessToken, CURRENT_FILTER_PATH, {
    method: "PUT",
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ expectedVersion, filter }),
  });
}

export function resetPersonalBidNoticeFilter(
  accessToken: string,
  expectedVersion: number | null,
  signal?: AbortSignal,
): Promise<PersonalBidNoticeFilterSnapshot> {
  return requestVersionMutation(accessToken, "/reset", expectedVersion, signal);
}

export function importCompanyPersonalBidNoticeFilter(
  accessToken: string,
  expectedVersion: number | null,
  signal?: AbortSignal,
): Promise<PersonalBidNoticeFilterSnapshot> {
  return requestVersionMutation(
    accessToken,
    "/import-company",
    expectedVersion,
    signal,
  );
}

function requestVersionMutation(
  accessToken: string,
  suffix: string,
  expectedVersion: number | null,
  signal?: AbortSignal,
): Promise<PersonalBidNoticeFilterSnapshot> {
  return requestPersonalFilter(accessToken, `${CURRENT_FILTER_PATH}${suffix}`, {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ expectedVersion }),
  });
}

async function requestPersonalFilter(
  accessToken: string,
  path: string,
  init?: RequestInit,
): Promise<PersonalBidNoticeFilterSnapshot> {
  if (!accessToken.trim()) throw new TypeError("accessToken is required");
  const data = await fetchBidApiData(path, {
    ...init,
    credentials: "include",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...init?.headers,
    },
  });
  return mapPersonalBidNoticeFilterResponse(data);
}

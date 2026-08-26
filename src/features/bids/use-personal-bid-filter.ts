"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

import { loadPublicBidList } from "@/data/bids/browser-reader";
import type {
  PublicBidListQuery,
  PublicBidListResult,
  PublicBidListUrlState,
} from "@/data/bids/contracts";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";

import {
  browserPersonalFilterDependencies,
  PersonalBidFilterController,
} from "./personal-filter-controller";

type UsePersonalBidFilterInput = {
  readonly initialUrlState: PublicBidListUrlState;
  readonly initialQuery: PublicBidListQuery;
  readonly initialResult: PublicBidListResult;
};

export function usePersonalBidFilter({
  initialQuery,
  initialResult,
  initialUrlState,
}: UsePersonalBidFilterInput) {
  const auth = useAuthSession();
  const [controller] = useState(
    () =>
      new PersonalBidFilterController(
        initialUrlState,
        initialQuery,
        initialResult,
        browserPersonalFilterDependencies(
          auth.acceptAuthentication,
          loadPublicBidList,
        ),
      ),
  );
  const state = useSyncExternalStore(
    (listener) => controller.subscribe(listener),
    () => controller.getState(),
    () => controller.getState(),
  );

  useEffect(() => {
    if (auth.status === "authenticated" && auth.authentication) {
      void controller.setSession({
        status: "authenticated",
        accountId: auth.authentication.account.id,
        accessToken: auth.authentication.accessToken,
      });
      return;
    }
    void controller.setSession({
      status: auth.status === "authenticated" ? "error" : auth.status,
    });
  }, [auth.authentication, auth.status, controller]);

  useEffect(() => () => controller.dispose(), [controller]);

  return { controller, state };
}

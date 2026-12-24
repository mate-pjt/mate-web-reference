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
import { readPublicBidListUrlState } from "./personal-filter-state";

/**
 * 서버가 준 첫 결과와 그 결과로 만든 controller의 짝.
 * 페이지를 넘기면 주소만 바뀌므로, 단건에서 뒤로 오면 Next는 처음 받은 1페이지 결과 객체를 그대로 다시 넘긴다.
 * 그때 떠나기 전 controller를 찾아 이어 쓴다. Next가 결과를 버리면 이 기억도 함께 사라진다.
 */
const controllers = new WeakMap<PublicBidListResult, PersonalBidFilterController>();

type UsePersonalBidFilterInput = {
  /** 지금 주소의 검색 문자열. 뒤로 왔을 때는 `initialUrlState`와 다를 수 있다. */
  readonly currentSearch: string;
  readonly initialUrlState: PublicBidListUrlState;
  readonly initialQuery: PublicBidListQuery;
  readonly initialResult: PublicBidListResult;
};

export function usePersonalBidFilter({
  currentSearch,
  initialQuery,
  initialResult,
  initialUrlState,
}: UsePersonalBidFilterInput) {
  const auth = useAuthSession();
  const [controller] = useState(
    () => {
      const previous = controllers.get(initialResult);
      const current = readPublicBidListUrlState(new URLSearchParams(currentSearch));
      if (previous?.canResume(current, auth.authentication?.account.id ?? null)) return previous;
      return new PersonalBidFilterController(
        initialUrlState,
        initialQuery,
        initialResult,
        browserPersonalFilterDependencies(
          auth.acceptAuthentication,
          loadPublicBidList,
        ),
      );
    },
  );
  // 목록에서 "입찰공고" 메뉴를 다시 누르면 Next는 화면을 그대로 두고 새 결과만 넘긴다. 그 결과로 돌아와도 찾도록 바뀔 때마다 적어 둔다.
  useEffect(() => { controllers.set(initialResult, controller); }, [controller, initialResult]);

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

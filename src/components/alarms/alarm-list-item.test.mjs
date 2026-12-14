import assert from "node:assert/strict";
import path from "node:path";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";

import { createServer } from "vite";

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
let resolveAlarmContent;
let companyMergeNotificationPath;
let bidNotificationPath;
let adminNotificationPath;
let membershipChangeNotificationPath;
let vite;

before(async () => {
  vite = await createServer({
    root: PROJECT_ROOT,
    appType: "custom",
    logLevel: "silent",
    server: { middlewareMode: true },
  });
  ({ resolveAlarmContent, companyMergeNotificationPath, membershipChangeNotificationPath, bidNotificationPath, adminNotificationPath } = await vite.ssrLoadModule("/src/components/alarms/alarm-list-item.tsx"));
});

after(async () => {
  await vite?.close();
});

const baseNotification = {
  notificationId: 1,
  resourceId: 10,
  title: null,
  body: null,
  actionPath: null,
  createdAt: "2026-09-01T08:30:00+09:00",
  readAt: null,
};

test("planned membership copy remains authoritative", () => {
  const content = resolveAlarmContent({
    ...baseNotification,
    type: "COMPANY_MEMBERSHIP_REQUEST_APPROVED",
    title: "ignored snapshot",
    body: "ignored snapshot body",
  });

  assert.equal(content.label, "회사 소속 신청");
  assert.deepEqual(content.lines, ["회사 소속 신청이 승인되었습니다.", "이제 회사 팀원 기능을 이용할 수 있어요."]);
});

test("company merge notifications use their snapshots and tolerate legacy rows without them", () => {
  assert.deepEqual(
    resolveAlarmContent({
      ...baseNotification,
      type: "COMPANY_MERGE_REJECTED",
      title: "회사 합치기",
      body: "회사 합치기 요청이 거절되었습니다.",
    }),
    {
      label: "회사 합치기",
      lines: ["회사 합치기 요청이 거절되었습니다."],
    },
  );

  assert.deepEqual(
    resolveAlarmContent({ ...baseNotification, type: "COMPANY_MERGE_CLEANUP_STARTED" }),
    {
      label: "메이트 소식",
      lines: ["새로운 소식이 있습니다.", "알림의 안내를 확인해 주세요."],
    },
  );
});

test("new merge notifications preserve server deadline snapshots and scoped detail links", () => {
  for (const type of ["COMPANY_MERGE_PROPOSAL_RECEIVED", "COMPANY_MERGE_REVIEW_OPENED", "COMPANY_MERGE_PROPOSAL_DECLINED"]) {
    const notification = { ...baseNotification, type, title: "합치기 제안", body: "9월 8일 응답 기한 · 7일 무응답 시 검토만 시작", actionPath: "/my/company-merge/10?companyId=20" };
    assert.equal(resolveAlarmContent(notification).lines[0], notification.body);
    assert.equal(companyMergeNotificationPath(notification), notification.actionPath);
    for (const actionPath of ["https://other.test/my/company-merge/10?companyId=20", "//other.test", "/my/company-merge/11?companyId=20", "/my/company-merge/10?companyId=20&redirect=bad", null]) {
      assert.equal(companyMergeNotificationPath({ ...notification, actionPath }), null);
    }
  }
});

test("member consent notification links only the matching authenticated history path", () => {
  const notification = { ...baseNotification, type: "COMPANY_MEMBERSHIP_CHANGE_REQUEST_RECEIVED", resourceId: 31, actionPath: "/my/team/change-requests/31" };
  assert.equal(membershipChangeNotificationPath(notification), notification.actionPath);
  for (const actionPath of ["https://other.test/my/team/change-requests/31", "//other.test", "/my/team/change-requests/32", "/my/team/change-requests/31?redirect=bad", null]) assert.equal(membershipChangeNotificationPath({ ...notification, actionPath }), null);
});

test("취소 소식은 서버에서 받은 제목과 공고명을 그대로 표시한다", () => {
  const notification = {
    ...baseNotification,
    type: "BID_NOTICE_CANCELLED",
    title: "입찰공고가 취소되었습니다",
    body: "체육관 환경개선 공사",
  };
  assert.deepEqual(resolveAlarmContent(notification), { label: notification.title, lines: [notification.body] });
});

test("backend bid action paths open the matching current bid route", () => {
  for (const type of ["BID_NOTICE_CORRECTED", "BID_NOTICE_CANCELLED", "BID_NOTICE_REANNOUNCED", "BID_NOTICE_DEADLINE_REMINDER", "BID_NOTICE_RESULT_COMPLETED"]) {
    assert.equal(bidNotificationPath({ ...baseNotification, type, actionPath: "/bid-notices/10" }), "/bids/10");
    assert.equal(bidNotificationPath({ ...baseNotification, type, actionPath: "/bids/10" }), "/bids/10");
    for (const actionPath of ["/bid-notices/11", "/bid-notices/10?next=x", "//evil.test/bid-notices/10", "/bid-notices/9007199254740992"]) assert.equal(bidNotificationPath({ ...baseNotification, type, actionPath }), null);
  }
});

test("admin notifications retain content and only link supported internal routes", () => {
  const notification = { ...baseNotification, type: "ADMIN_DIRECT_NOTIFICATION", title: "메이트 안내", body: "알림 본문", actionPath: "/news/company-merge" };
  assert.equal(adminNotificationPath(notification), "/news/company-merge");
  assert.deepEqual(resolveAlarmContent(notification), { label: "메이트 안내", lines: ["알림 본문"] });
  assert.equal(adminNotificationPath({ ...notification, actionPath: "/bids/99?tab=detail" }), "/bids/99?tab=detail");
  for (const actionPath of ["https://evil.test", "//evil.test", "/%2fevil.test", "/%25252fevil.test", "/%255cevil.test", "/api/private", "/notices", "/auth/callback", "/preview/alarms", "/bids/9007199254740992", "/bids\\evil", "/bids\n"]) assert.equal(adminNotificationPath({ ...notification, actionPath }), null, actionPath);
});

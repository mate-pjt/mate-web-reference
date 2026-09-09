import assert from "node:assert/strict";
import path from "node:path";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";

import { createServer } from "vite";

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
let resolveAlarmContent;
let companyMergeNotificationPath;
let membershipChangeNotificationPath;
let vite;

before(async () => {
  vite = await createServer({
    root: PROJECT_ROOT,
    appType: "custom",
    logLevel: "silent",
    server: { middlewareMode: true },
  });
  ({ resolveAlarmContent, companyMergeNotificationPath, membershipChangeNotificationPath } = await vite.ssrLoadModule("/src/components/alarms/alarm-list-item.tsx"));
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
      label: "회사 소식",
      lines: ["회사와 관련된 새로운 소식이 있습니다.", "회사 관리 화면에서 확인해 주세요."],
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

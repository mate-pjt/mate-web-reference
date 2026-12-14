// 화면 모델과 /preview 화면용 고정 예시다. 실제 /news 화면은 client.ts로 Backend 공개 API를 읽는다.
export type NewsCategory = "UPDATE" | "NOTICE";
export type NewsSummary = { id: string; type: NewsCategory; date: string; title: string; summary: string };
export type NewsArticle = NewsSummary & { body: string };
const articles: readonly NewsArticle[] = [
  {
    id: "company-merge", type: "UPDATE", date: "2026.05.24",
    title: "복잡했던 회사 통합 검토, 이제 탭 한 번으로 끝내세요!",
    summary: "팀원 권한 설정부터 회사 정보 검토까지 한눈에 파악할 수 있는 통합 검토 워크플로우가 새롭게 오픈했어요.",
    body: [
      "> ### 💡 이번 업데이트 핵심 정리\n>\n> - 팀원 권한과 회사 정보를 탭별로 차근차근 검토할 수 있어요.\n> - 검토 상태가 색상 톤(미검토/검토중/검토완료)으로 직관적으로 표시돼요.\n> - 거절하면 지금까지 검토한 내용이 지워지고, 상대방에게 사유가 함께 전달돼요.",
      "안녕하세요, 메이트 팀입니다!  \n그동안 다른 회사에서 들어온 통합 요청을 검토할 때, 어떤 정보를 먼저 봐야 할지 헷갈리거나 불편하셨죠?  \n이번 업데이트를 통해 가장 직관적이고 쉬운 검토 워크플로우를 준비했어요.",
      "## 1. 단계별 검토 탭 제공",
      "기존 팀원 권한 설정부터 가져올 회사 정보까지, 순서대로 탭을 이동하며 차근차근 검토할 수 있어요. 검토가  \n끝날 때마다 상단 탭에 파란색 체크 뱃지가 업데이트되어 내가 어디까지 확인했는지 한눈에 알 수 있어요.",
      "> ### 📣 꼭! 확인해보세요!\n>\n> 마지막 '회사통합' 탭은 앞선 검토 과정이 모두 끝난 뒤 활성화돼요. 실수로 검토 없이 바로 합쳐지는 일을 방지하기  \n> 위해 안전장치를 더했어요.",
      "## 2. 부담 없는 거절 및 투명한 사유 전달",
      "잘못 들어온 요청이거나 권한 재설정이 필요한 경우, 망설이지 말고 거절해 보세요. 거절 버튼을 누르면  \n작성하던 내용이 지워지고 상대방에게도 알림과 거절사유가 명확히 전달돼요.",
    ].join("\n\n"),
  },
  {
    id: "privacy-notice", type: "NOTICE", date: "2026.05.24",
    title: "개인정보 처리방침 개정 안내",
    summary: "메이트 서비스의 개인정보 처리방침이 일부 개정되어 사전 안내해 드립니다. 자세한 내용은 상세페이지를 확인해 주세요.",
    body: [
      "메이트를 이용해 주시는 여러분께 안내드려요.",
      "서비스에서 개인정보를 사용하는 목적과 처리 절차를 더 쉽게 확인할 수 있도록 개인정보 처리방침을 정비하고 있어요.",
      "이 내용은 기획 화면을 확인하기 위한 예시 공지입니다. 실제 정책 변경과 시행일은 정식 공지에서 안내드려요.",
    ].join("\n\n"),
  },
];
export function readNews(): readonly NewsArticle[] { return articles; }
export function readNewsArticle(id: string): NewsArticle | undefined { return articles.find(article => article.id === id); }

// 화면 모델과 /preview 화면용 고정 예시다. 실제 /news 화면은 client.ts로 Backend 공개 API를 읽는다.
export type NewsCategory = "UPDATE" | "NOTICE";
export type NewsSummary = { id: string; type: NewsCategory; date: string; title: string; summary: string };
export type NewsArticle = NewsSummary & { paragraphs: readonly string[] };
const articles: readonly NewsArticle[] = [
  { id: "company-merge", type: "UPDATE", date: "2026.05.24", title: "복잡했던 회사 통합 검토, 이제 탭 한 번으로 끝내세요!", summary: "팀원 권한 설정부터 회사 정보 검토까지 한눈에 파악할 수 있는 통합 검토 워크플로우가 새롭게 오픈했어요.", paragraphs: ["회사 통합을 더 편리하게 검토할 수 있도록 화면이 새로워졌어요.", "함께할 팀원을 선택하고, 팀원의 직급과 권한을 확인해 주세요. 회사 정보까지 검토하면 마지막으로 통합 내용을 확인할 수 있어요.", "나의 회사 통합 메뉴에서 새로운 검토 화면을 만나보세요."] },
  { id: "privacy-notice", type: "NOTICE", date: "2026.05.24", title: "개인정보 처리방침 개정 안내", summary: "메이트 서비스의 개인정보 처리방침이 일부 개정되어 사전 안내해 드립니다. 자세한 내용은 상세페이지를 확인해 주세요.", paragraphs: ["메이트를 이용해 주시는 여러분께 안내드려요.", "서비스에서 개인정보를 사용하는 목적과 처리 절차를 더 쉽게 확인할 수 있도록 개인정보 처리방침을 정비하고 있어요.", "이 내용은 기획 화면을 확인하기 위한 예시 공지입니다. 실제 정책 변경과 시행일은 정식 공지에서 안내드려요."] },
];
export function readNews(): readonly NewsArticle[] { return articles; }
export function readNewsArticle(id: string): NewsArticle | undefined { return articles.find(article => article.id === id); }

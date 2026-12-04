export const figmaNotifications = [
  { id: 1, icon: "bid_ing", title: "입찰공고", body: "R25BK01252718-000 대전보건대학교 혁신지원사업 학과 환경개선공사(시스템에어컨설치)\n공고가 정정되었습니다. 확인해주세요!", href: "/preview/bids/1" },
  { id: 2, icon: "bid_ing", title: "입찰공고", body: "R25BK01252718-000 대전보건대학교 혁신지원사업 학과 환경개선공사(시스템에어컨설치)\n개찰완료되었습니다. 확인해주세요!", href: "/preview/bids/1" },
  { id: 3, icon: "company", title: "회사 정보 관리", body: "새로운 한 해가 밝았어요! 2026년에도 사장님께 딱 맞는 공고를 찾아드릴 수 있도록,\n지금 바로 회사 정보를 최신으로 업데이트해 보세요.", href: "/preview/my" },
  { id: 4, icon: "mate", title: "메이트 소식", body: "반가워요 사장님! 사장님의 성공적인 투찰을 위해 메이트가 오늘부터 새로운 소식을 전해드릴게요.\n함께 힘차게 시작해 봐요!", href: "/preview/my" },
];

// The popover frames contain three messages and a shorter correction snapshot.
// Keep this source content in fixture data; the API component renders its response unchanged.
export const figmaPopoverNotifications = figmaNotifications.filter(notice => notice.id !== 2).map(notice => ({
  ...notice,
  body: notice.id === 1
    ? "R25BK01252718-000 대전보건대학교 혁신지원사업 학과 환경\n개선공사(시스템에어컨설치) 공고가 정정되었습니다."
    : notice.body.replaceAll("\n", notice.id === 4 ? "  " : " "),
}));

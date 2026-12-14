import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent } from "storybook/test";

import { AuthSessionProvider } from "@/features/auth/session/auth-session-provider";
import { mockQnaItems } from "@/mocks/qna";
import { QnaScreen } from "./qna-screen";

const meta = {
  title: "Pages/QnaScreen",
  component: QnaScreen,
  parameters: { nextjs: { appDirectory: true, navigation: { pathname: "/preview/qna" } } },
  decorators: [(Story) => <AuthSessionProvider><Story /></AuthSessionProvider>],
  args: { items: mockQnaItems, preview: true },
} satisfies Meta<typeof QnaScreen>;

export default meta;

export const HeadingSpacing: StoryObj<typeof meta> = {
  name: "모든 답변을 펼쳤을 때만 안내 문구를 띄어 쓴다",
  play: async ({ canvas }) => {
    const description = canvas.getByText(/^공고 매칭부터 실시간 알림까지/);
    const questions = mockQnaItems.map(({ question }) => canvas.getByText(question.trim()));
    const collapsed = "공고 매칭부터 실시간 알림까지, 원하는 답변을 바로 찾아보세요!";
    const expanded = "공고 매칭부터 실시간 알림까지, 원하는 답변을 바로 찾아 보세요!";

    await expect(description.innerText).toBe(collapsed);
    await userEvent.click(questions[0]);
    await expect(description.innerText).toBe(collapsed);

    for (const question of questions.slice(1)) await userEvent.click(question);
    await expect(description.innerText).toBe(expanded);

    await userEvent.click(questions[0]);
    await expect(description.innerText).toBe(collapsed);
  },
};

# Mate AI Feature Workflow Plan

This is the v0.1 AI harness workflow for feature work in Mate.

## Required Flow

1. Structure requirements.
2. Design the change.
3. Implement the smallest scoped change.
4. Verify with available commands.
5. If verification fails, fix and verify again.
6. Repeat automatic fixes at most 3 times.
7. Check whether `docs/ai-context` documents need updates.
8. Run Review Gate to decide whether verifier and `$ai-review` are required.
9. Return PASS only after verification succeeds, documentation update need is checked, Review Gate is complete, and any explicitly documented exception is accepted by the developer.
10. Run final developer-facing code review before PR or commit.

## Status

### Completed

- 2026-10-19: 기존 API로 가능한 테스트 프론트 수정 Goal 완료. 감사 44개 중 수정29·제한 명시 후 수정2·BE 필요10·콘텐츠/접수 필요3. 전체 301개 테스트, lint, tsc, production build 통과. [현재 결과](../../API_REMEDIATION.md), [잔여 작업](../../BACKEND_WORK_REMAINING.md). 실제 서버/브라우저 E2E는 기존 origin 차단으로 미실행이며 제품 전체 완료를 뜻하지 않는다.
- AI harness v0.1 baseline is accepted as the Mate team baseline for AI-assisted feature work.
- 2026-06-25: Ran a Figma-driven shared UI task (`SelectBox` / `SelectMenu`) through `$feature-workflow` -> verifier -> `$ai-review`; `pnpm lint` and `pnpm build` passed.
- 2026-06-26: Clarified that Review Gate may run the read-only verifier subagent without separate user confirmation when verifier is required.
- 2026-06-26: Treated the successful Figma shared UI task as the initial proof that the v0.1 workflow is usable, while keeping iterative refinement open.
- 2026-06-26: Implemented another Figma-driven shared UI task (`BidCard`) through `$feature-workflow`; `pnpm lint`, `pnpm build`, and `pnpm build-storybook` passed.
- 2026-06-26: Implemented Figma-driven reusable filter popover and popup component sets through `$feature-workflow`; `pnpm lint`, `pnpm build`, and `pnpm build-storybook` passed.
- 2026-07-14: Implemented the Figma-driven home page with local Figma illustration assets, existing `BidCard`/button primitives, and an approved frontend-only mock auth redirect contract for the future recommended bids view; static verification passed.
- 2026-07-15: Implemented the Figma-driven `/bids` list with four URL-backed views, reusable controlled filter popovers, mock search/filter/pagination, result-specific table columns, empty state, and the approved recommended-view auth redirect; static verification passed.
- 2026-08-10: Completed PR-readiness fixes for the home/auth/bid-list flow: representative home cards, non-empty default result fixtures, `bidStartedAt` period semantics, URL preset normalization, Escape dismissal, and same-origin mock auth return-path validation. `pnpm lint`, `pnpm build`, `pnpm build-storybook`, and desktop/mobile browser flow checks passed.
- 2026-08-11: Implemented the Figma-driven `/alarms` page with alternating list surfaces independent of read state, per-item read handling, edit/select/delete flows, empty state, 3-second deletion toast, and shared danger button/large circle-checkbox variants. Static, Storybook, and desktop/mobile browser verification passed.
- 2026-08-12: Extracted the alarm deletion toast into a reusable Sonner-backed `ToastViewport` / `showToast` UI primitive with single-toast replacement, configurable duration, built-in enter/exit motion, reduced-motion support, and Storybook coverage.
- 2026-08-12: Introduced mock-backed read data layers for home/bid list/bid detail and Q&A, removed direct bid/Q&A mock imports from Pages and Components, moved mock filtering/pagination behind Reader contracts, and documented the future DTO/mapper/HTTP Reader and Mutation integration rules.
- 2026-08-12: Implemented the Figma-driven `/qna` page with five structured mock answers, independently multi-open native accordions, responsive answer layout, and an anchor-based page-top control. Static checks plus desktop/mobile browser scenarios passed.

### In Progress

- No active harness workflow item.

### Next

- 다음 제품 작업은 [Backend·콘텐츠·운영 작업표](../../BACKEND_WORK_REMAINING.md)의 계약과 사용자 제공 콘텐츠를 기준으로 정한다.
- TODO: Continue using `$feature-workflow` for the next scoped feature and refine the harness only when a concrete gap appears.

## Status Update Rules

- After feature work completes, update Completed, In Progress, and Next only when the state is clear from the task and repository evidence.
- If the state is uncertain or depends on product/team priority, do not guess; ask the developer with a recommended update.

## Requirement Structuring

Before implementation, write:

- Requirement summary
- Success criteria
- In scope
- Out of scope
- Reference files
- Open questions

Ask at most 3 questions. Each question must include a recommended answer so the developer can approve quickly.

If a safe assumption is possible, state it as an assumption and continue. If the assumption could change product behavior, ask first.

## Design Before Code

Before editing files, present:

- Files to modify
- Expected impact area
- Implementation steps
- Risks
- Verification method

Keep the design scoped to one requirement. Do not combine unrelated refactors, formatting, package changes, or documentation updates with runtime implementation.

## Implementation Rules

- Preserve the existing `src/` structure.
- Prefer existing app patterns and local utilities.
- Do not add a new library unless the developer explicitly approves it.
- Do not touch unrelated files or pre-existing branch changes.
- Do not read or record `.env` values or secrets.
- Keep comments sparse and useful.

## Verification Commands

Use only commands backed by actual `package.json` scripts.

Primary verification commands:

```bash
pnpm lint
pnpm build
```

For Storybook configuration, component stories, or shared UI catalog changes, also run:

```bash
pnpm build-storybook
```

Use `pnpm dev` only when interactive/browser verification is needed. Use `pnpm start` only after a successful build when serving the production app is relevant.

2026-10-19 기준 `pnpm test`는 실제 package.json에 존재하며 73개 테스트 파일을 실행한다. `pnpm type-check`와 `pnpm format`은 여전히 임의로 만들지 않는다. 타입 검사는 설치된 TypeScript CLI를 직접 실행한다.

## Failure Loop

For failed verification:

1. Capture the failing command and key error.
2. Identify the likely cause from actual code and logs.
3. Apply the smallest fix within the original scope.
4. Re-run the failed command, then the full planned verification set when practical.

Stop automatic fixes after 3 failed attempts. At that point, report:

- What failed
- What was tried
- Why the agent is not confident continuing
- What developer decision or context is needed

## Completion Report

Final reports should include:

- Requirement status: PASS or blocked
- Changed files
- Verification commands and results
- Known TODOs or assumptions
- Any review findings that still require developer judgment

# 화면 증거

화면 PR은 사용자가 눈으로 확인할 증거를 남긴다. Backend 짝 작업이면 이 화면이 그 Backend 변경의 증거가 된다. pstack의 Prove It Works를 Mate에서 지키는 방법이다.

## 흐름

1. **Backend.** 짝이 되는 Backend branch의 worktree에서 로컬 서버를 띄운다(`.agents/bin/dev-server`, 또는 그 저장소 `.agents/docs/evidence.md`가 안내하는 증빙 서버). 합성 데이터와 합성 인증만 쓰고 실제 계정·토큰은 쓰지 않는다. 운영·테스트 서버(`api-test.mate-bid.com` 등)에 붙인 화면은 Backend 변경의 증거가 되지 않는다.
2. **화면.** 이 저장소 worktree에서 `NEXT_PUBLIC_MATE_API_BASE_URL=http://127.0.0.1:<port> pnpm exec next dev --port 3000`.
3. **시나리오.** 바뀐 화면의 정상 경로와 중요한 실패 경로를 정한다. 데이터는 `@example.invalid` 같은 실제가 아닌 값만 쓴다.
4. **캡처.** 변경된 화면의 PNG와 필요하면 짧은 녹화를 남긴다. 브라우저는 설치된 `/usr/bin/google-chrome`을 쓴다.
5. **확인.** 캡처를 직접 열어 시나리오대로 보이는지, 화면이 로컬 Backend의 실제 응답을 보여 주는지 본다.
6. **업로드.** `.agents/bin/evidence-upload <key> <파일...>`. 출력되는 `경로, sha256, 링크`를 manifest와 댓글에 쓴다. 폴더는 링크가 있는 누구나 볼 수 있으므로 합성 데이터 화면만 올린다.
7. **설명.** 해당 Plane 이슈에 댓글로 시나리오, 기대 → 실제 결과, 근거(관련 테스트), Drive 링크를 남긴다. 파일은 첨부하지 않는다.
8. **manifest.** `build/reports/pr-evidence/<key>.json`을 commit 직전 상태로 만든다. `.agents/bin/workflow guard commit`이 검사한다.
9. **PR.** 본문 `## 화면 증거`에 Plane 댓글 링크와 Drive 링크를, Backend 짝 작업이면 Backend PR 링크도 넣는다.

화면으로 보여 줄 수 없는 변경이면 `mode: unavailable`로 사유와 대체 검증을 남기고 PR 본문에 화면 미검증을 밝힌다. 하네스·문서 변경은 `unavailable`이 기본이다.

## 도구 준비 (mate-dev에 한 번)

- `rclone`(`~/.local/bin`)과 Drive remote `mate-evidence:`(scope `drive.file`).
- 이 저장소 의존성: worktree마다 `pnpm install --frozen-lockfile`.

## manifest

```json
{
  "issue": "<key>", "head": "<git HEAD>", "subject_sha256": "<.agents/bin/pr-evidence.py의 subject_digest>",
  "mode": "ui", "environment": "...", "captured_at": "<ISO-8601>", "scenario": "...", "limitations": "...",
  "artifacts": [{"path": "<로컬 절대경로>", "sha256": "...", "url": "<Drive 링크>"}]
}
```

`unavailable`이면 `artifacts` 대신 `unavailable_reason`과 `alternative_validation`(command, result, log_path, sha256)을 쓴다.

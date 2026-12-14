"use client";

import { useRef, useState } from "react";
import { RightArrowIcon } from "@/components/icons";
import { ButtonLink } from "@/components/ui/button";
import Image from "@/components/ui/figma-image";
import { ActionButton } from "@/components/ui/reference-controls";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import { sendFeedback, type FeedbackResult } from "@/data/feedback/client";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";

const errors = {
  invalid: "의견 내용을 확인해 주세요. 앞뒤 공백을 제외하고 1~2,000자까지 보낼 수 있어요.",
  unauthorized: "로그인 정보를 확인할 수 없어요. 다시 로그인해 주세요.",
  forbidden: "의견을 보낼 권한이 없어요.",
  conflict: "다른 의견과 요청이 겹쳤어요. 내용을 확인하고 다시 보내 주세요.",
  unknown: "의견 접수 여부를 확인하지 못했어요. 다시 시도해 주세요.",
};

export function FeedbackPanel({ preview, returnTo }: { preview: boolean; returnTo: "/my/settings" | "/qna" }) {
  const { authentication, status, refreshAuthentication } = useAuthSession();
  const [open, setOpen] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const checking = status === "loading" || retrying;
  const settings = returnTo === "/my/settings";
  const close = () => setOpen(false);

  async function retrySession(event: React.MouseEvent<HTMLButtonElement>) {
    event.currentTarget.closest<HTMLElement>('[role="dialog"]')?.focus();
    setRetrying(true);
    try {
      await refreshAuthentication();
    } catch {
      // 일시 오류는 재시도 화면을 유지하고 세션 만료는 인증 상태가 바뀌면 안내한다.
    } finally {
      setRetrying(false);
    }
  }

  return <>
    <button type="button" aria-label="의견 보내기" onClick={() => setOpen(true)}
      className="mt-[50px] flex min-h-24 w-full flex-wrap items-center gap-4 rounded-2xl bg-primary-100 p-6 text-left sm:flex-nowrap">
      <Image loading="eager" src="/icon/24dp/mate.svg" width={48} height={48} alt="" />
      <span className={settings ? "relative top-px flex-1" : "flex-1"}>
        <strong className={`block text-lg font-bold leading-[25px] ${settings ? "text-grayscale-700" : "text-grayscale-800"}`}>여러분의 의견으로 새로워지는 메이트!</strong>
        <span className={`block text-base font-medium leading-[22px] text-grayscale-600 ${settings ? "relative top-px" : ""}`}>
          이용 중 불편했던 점이나 바라는 점을 알려주시면 빠르게 반영할게요{settings ? "." : "!"}
        </span>
      </span>
      <span className="ml-auto flex h-12 shrink-0 items-center gap-1 px-[18px] text-base font-semibold text-primary-700">
        <span className={settings ? "relative top-px" : ""}>의견 보내기</span><RightArrowIcon className="size-5" />
      </span>
    </button>
    {preview || authentication ? (
      <FeedbackForm key={preview ? "preview" : authentication?.account.id}
        open={open} onClose={close} accessToken={preview ? undefined : authentication?.accessToken} />
    ) : open ? (
      <ReferenceDialog title="메이트에 의견 보내기" onClose={close}
        footer={!checking && (status === "error"
          ? <ActionButton onClick={retrySession}>다시 시도</ActionButton>
          : <ButtonLink href={`/auth?returnTo=${returnTo}`}>로그인</ButtonLink>)}>
        {checking ? "로그인 정보를 확인하고 있어요."
          : status === "error" ? "로그인 정보를 확인하지 못했어요. 다시 시도해 주세요."
          : "의견을 보내려면 로그인이 필요해요."}
      </ReferenceDialog>
    ) : null}
  </>;
}

function FeedbackForm({ open, onClose, accessToken }: {
  open: boolean;
  onClose: () => void;
  accessToken?: string;
}) {
  const [text, setText] = useState("");
  const [state, setState] = useState<"editing" | "sending" | FeedbackResult>("editing");
  const attempt = useRef<{ message: string; key: string; pending: boolean } | null>(null);
  if (!open) return null;

  const message = text.trim();
  const count = Array.from(message).length;
  const tooLong = count > 2000;
  const malformed = message.includes("\0") || !message.isWellFormed();
  const busy = state === "sending";
  const disabled = !accessToken || busy || !count || tooLong || malformed;

  async function submit() {
    if (disabled || !accessToken || attempt.current?.pending) return;
    const key = attempt.current?.message === message ? attempt.current.key : crypto.randomUUID();
    attempt.current = { message, key, pending: true };
    setState("sending");
    const result = await sendFeedback(accessToken, message, key);
    attempt.current = result === "accepted" || result === "conflict" ? null : { message, key, pending: false };
    if (result === "accepted") setText("");
    setState(result);
  }

  if (state === "accepted") {
    const done = () => { setState("editing"); onClose(); };
    return <ReferenceDialog title="의견을 보냈어요" variant="notice" icon="check_circle" onClose={done}
      footer={<ActionButton onClick={done}>확인</ActionButton>}>
      <p role="status">소중한 의견을 보내주셔서 감사해요.</p>
    </ReferenceDialog>;
  }

  return <ReferenceDialog title="메이트에 의견 보내기" onClose={() => { if (!busy) onClose(); }}
    footer={<ActionButton disabled={disabled} onClick={submit}>
      {busy ? "보내는 중…" : state === "unknown" ? "다시 시도" : "의견 작성 완료"}
    </ActionButton>}>
    <textarea aria-label="의견" value={text} readOnly={busy} aria-invalid={tooLong || malformed || state === "invalid"}
      onChange={event => { setText(event.target.value); setState("editing"); }}
      placeholder="메이트에 바라는 점을 자유롭게 작성해 주세요."
      className="min-h-40 w-full rounded-lg border border-grayscale-200 p-3" />
    <p className="text-right text-grayscale-600">{count.toLocaleString("ko-KR")} / 2,000자</p>
    {!accessToken && <p>미리보기에서는 의견을 전송하지 않아요.</p>}
    {malformed && <p role="alert" className="text-danger">지원하지 않는 문자가 포함돼 있어요. 내용을 확인해 주세요.</p>}
    {tooLong && <p role="alert" className="text-danger">앞뒤 공백을 제외하고 2,000자까지 입력해 주세요.</p>}
    {state !== "editing" && state !== "sending" && <p role="alert" className="text-danger">{errors[state]}</p>}
  </ReferenceDialog>;
}

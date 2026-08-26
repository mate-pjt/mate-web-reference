"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { Button, ButtonLink } from "@/components/ui/button";
import { CheckboxSquare } from "@/components/ui/checkbox";
import { TextInput } from "@/components/ui/input";
import type {
  RequiredAgreement,
  SocialSignupContextResponse,
} from "@/data/auth/api-types";
import {
  AuthApiError,
  beginGoogleAuthentication,
  completeSocialSignup,
  getCurrentSocialSignup,
} from "@/data/auth/client";
import {
  COMPANY_INVITATION_HANDOFF_PATH,
  resolvePostAuthPath,
} from "@/lib/auth-redirect";
import { getAuthErrorMessage } from "./auth-error-message";
import { useAuthSession } from "./session/auth-session-provider";

type SocialSignupClientProps = {
  readonly returnTo: string;
  readonly errorCode?: string;
};

const AGREEMENT_LABELS: Readonly<Record<string, string>> = {
  TERMS_OF_SERVICE: "서비스 이용약관",
  PRIVACY_POLICY: "개인정보 처리방침",
};

const ALLOWED_AGREEMENT_CODES = [
  "TERMS_OF_SERVICE",
  "PRIVACY_POLICY",
] as const;

function hasValidAgreementContract(
  agreements: readonly RequiredAgreement[],
): boolean {
  if (agreements.length === 0) return false;

  const codes = new Set<string>();
  for (const agreement of agreements) {
    if (!agreement.code.trim() || !agreement.version.trim() || codes.has(agreement.code)) {
      return false;
    }
    if (!ALLOWED_AGREEMENT_CODES.includes(agreement.code as (typeof ALLOWED_AGREEMENT_CODES)[number])) {
      return false;
    }
    codes.add(agreement.code);
  }

  return (
    codes.size === ALLOWED_AGREEMENT_CODES.length &&
    ALLOWED_AGREEMENT_CODES.every((code) => codes.has(code))
  );
}

export function SocialSignupClient({
  returnTo,
  errorCode,
}: SocialSignupClientProps) {
  const router = useRouter();
  const { acceptAuthentication } = useAuthSession();
  const [context, setContext] = useState<SocialSignupContextResponse | null>(null);
  const [loadingError, setLoadingError] = useState<string | null>(
    errorCode ? getAuthErrorMessage(errorCode) : null,
  );
  const [name, setName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [mobilePhone, setMobilePhone] = useState("");
  const [acceptedCodes, setAcceptedCodes] = useState<ReadonlySet<string>>(new Set());
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    if (errorCode) return;

    let active = true;
    void getCurrentSocialSignup()
      .then((result) => {
        if (!active) return;
        if (!hasValidAgreementContract(result.requiredAgreements)) {
          setLoadingError(
            "필수 약관 정보를 확인할 수 없어요. 잠시 후 다시 시도해 주세요.",
          );
          return;
        }
        setContext(result);
        setName(result.suggestedName ?? "");
      })
      .catch((error: unknown) => {
        if (!active) return;
        setLoadingError(
          error instanceof AuthApiError
            ? getAuthErrorMessage(error.code)
            : getAuthErrorMessage(),
        );
      });

    return () => {
      active = false;
    };
  }, [errorCode]);

  const allAccepted = useMemo(
    () =>
      context !== null &&
      context.requiredAgreements.length > 0 &&
      context.requiredAgreements.every((agreement) =>
        acceptedCodes.has(agreement.code),
      ),
    [acceptedCodes, context],
  );

  function toggleAgreement(agreement: RequiredAgreement, accepted: boolean) {
    setAcceptedCodes((current) => {
      const next = new Set(current);
      if (accepted) next.add(agreement.code);
      else next.delete(agreement.code);
      return next;
    });
  }

  function toggleAll(accepted: boolean) {
    setAcceptedCodes(
      accepted && context
        ? new Set(context.requiredAgreements.map((agreement) => agreement.code))
        : new Set(),
    );
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!context || submitting) return;

    const trimmedName = name.trim();
    if (!trimmedName) {
      setSubmitError("이름을 입력해 주세요.");
      return;
    }
    if (!allAccepted) {
      setSubmitError("필수 약관에 모두 동의해 주세요.");
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    try {
      const authentication = await completeSocialSignup({
        name: trimmedName,
        ...(birthDate ? { birthDate } : {}),
        ...(mobilePhone.trim() ? { mobilePhone: mobilePhone.trim() } : {}),
        agreementAcceptances: context.requiredAgreements
          .filter((agreement) => acceptedCodes.has(agreement.code))
          .map(({ code, version }) => ({ code, version })),
      });
      acceptAuthentication(authentication);
      if (resolvePostAuthPath(returnTo) === COMPANY_INVITATION_HANDOFF_PATH) {
        router.replace(COMPANY_INVITATION_HANDOFF_PATH);
        return;
      }
      setCompleted(true);
    } catch (error: unknown) {
      setSubmitError(
        error instanceof AuthApiError
          ? getAuthErrorMessage(error.code)
          : getAuthErrorMessage(),
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (completed) return <SignupCompleted />;

  if (loadingError) {
    return (
      <SignupStateCard
        description={loadingError}
        onRestart={() => beginGoogleAuthentication(returnTo)}
        title="회원가입을 이어갈 수 없어요"
      />
    );
  }

  if (!context) {
    return (
      <SignupStateCard
        description="Google에서 확인한 가입 정보를 불러오고 있어요."
        loading
        title="회원가입 준비 중"
      />
    );
  }

  return (
    <section className="w-full max-w-[520px] rounded-2xl border border-grayscale-100 bg-white p-8 shadow-[var(--shadow-floating)]">
      <h1 className="type-heading-3 text-grayscale-900">회원 정보 확인</h1>
      <p className="mt-3 type-body-8 text-grayscale-600">
        Google에서 확인한 이메일로 Mate 계정을 만들어요.
      </p>

      <form className="mt-8 space-y-5" onSubmit={submit}>
        <Field label="가입 이메일">
          <TextInput className="w-full" clearable={false} readOnly value={context.verifiedEmail} />
        </Field>
        <Field label="이름" required>
          <TextInput
            autoComplete="name"
            className="w-full"
            maxLength={50}
            onValueChange={setName}
            placeholder="이름을 입력해 주세요"
            required
            value={name}
          />
        </Field>
        <Field label="생년월일 (선택)">
          <TextInput
            autoComplete="bday"
            className="w-full"
            onValueChange={setBirthDate}
            type="date"
            value={birthDate}
          />
        </Field>
        <Field label="휴대폰 번호 (선택)">
          <TextInput
            autoComplete="tel"
            className="w-full"
            inputMode="tel"
            maxLength={20}
            onValueChange={setMobilePhone}
            placeholder="010-0000-0000"
            value={mobilePhone}
          />
          <p className="mt-2 type-caption-3 text-grayscale-500">
            인증된 번호가 아니며 로그인이나 계정 복구에는 사용하지 않아요.
          </p>
        </Field>

        <div className="rounded-xl bg-grayscale-50 p-4">
          <AgreementCheckbox
            checked={allAccepted}
            label="필수 약관에 모두 동의"
            onCheckedChange={toggleAll}
            strong
          />
          <div className="my-3 h-px bg-grayscale-200" />
          <div className="space-y-3">
            {context.requiredAgreements.map((agreement) => (
              <AgreementCheckbox
                checked={acceptedCodes.has(agreement.code)}
                key={`${agreement.code}:${agreement.version}`}
                label={`[필수] ${agreement.title.trim() || AGREEMENT_LABELS[agreement.code] || agreement.code} (${agreement.version})`}
                onCheckedChange={(accepted) => toggleAgreement(agreement, accepted)}
              />
            ))}
          </div>
        </div>

        {submitError ? (
          <p className="type-body-8 text-danger" role="alert">{submitError}</p>
        ) : null}

        <Button className="h-12 w-full" disabled={submitting} size="lg" type="submit">
          {submitting ? "가입 중..." : "Mate 시작하기"}
        </Button>
      </form>
    </section>
  );
}

function Field({
  label,
  required = false,
  children,
}: {
  readonly label: string;
  readonly required?: boolean;
  readonly children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-2 block type-body-7 text-grayscale-800">
        {label}{required ? <span className="ml-1 text-danger">*</span> : null}
      </span>
      {children}
    </label>
  );
}

function AgreementCheckbox({
  checked,
  label,
  onCheckedChange,
  strong = false,
}: {
  readonly checked: boolean;
  readonly label: string;
  readonly onCheckedChange: (checked: boolean) => void;
  readonly strong?: boolean;
}) {
  return (
    <div className="flex items-center gap-2">
      <CheckboxSquare ariaLabel={label} checked={checked} onCheckedChange={onCheckedChange} />
      <span className={strong ? "type-body-6 text-grayscale-900" : "type-body-8 text-grayscale-700"}>
        {label}
      </span>
    </div>
  );
}

function SignupCompleted() {
  return (
    <section className="w-full max-w-[680px] rounded-2xl border border-grayscale-100 bg-white p-8 shadow-[var(--shadow-floating)]">
      <div className="text-center">
        <h1 className="type-heading-3 text-grayscale-900">Mate 가입 완료!</h1>
        <p className="mt-3 type-body-8 text-grayscale-600">
          이제 원하는 방식으로 Mate를 시작해 보세요.
        </p>
      </div>

      <div className="mt-8 grid gap-3 md:grid-cols-3">
        <ButtonLink className="min-h-28 flex-col gap-2" href="/bids" size="lg">
          <span>바로 시작</span>
          <span className="type-caption-3 font-normal">입찰공고 보기</span>
        </ButtonLink>
        <ButtonLink className="min-h-28 flex-col gap-2" href="/auth/company/find" size="lg" variant="secondary">
          <span>기존 회사 찾기</span>
          <span className="type-caption-3 font-normal">소속 신청하기</span>
        </ButtonLink>
        <ButtonLink className="min-h-28 flex-col gap-2" href="/auth/company/register" size="lg" variant="secondary">
          <span>회사 등록</span>
          <span className="type-caption-3 font-normal">인증 또는 미인증 등록</span>
        </ButtonLink>
      </div>
    </section>
  );
}

function SignupStateCard({
  title,
  description,
  loading = false,
  onRestart,
}: {
  readonly title: string;
  readonly description: string;
  readonly loading?: boolean;
  readonly onRestart?: () => void;
}) {
  return (
    <section className="w-full max-w-[440px] rounded-2xl border border-grayscale-100 bg-white p-8 text-center shadow-[var(--shadow-floating)]">
      {loading ? (
        <span aria-hidden className="mx-auto mb-5 block size-9 animate-spin rounded-full border-4 border-primary-200 border-t-primary-400" />
      ) : null}
      <h1 className="type-heading-5 text-grayscale-900">{title}</h1>
      <p className="mt-3 type-body-8 text-grayscale-600">{description}</p>
      {onRestart ? (
        <Button className="mt-7" onClick={onRestart} size="lg">Google 로그인 다시 시작</Button>
      ) : null}
    </section>
  );
}

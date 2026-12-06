"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "@/lib/fixture-aware-router";
import { showOnboardingWelcome } from "./onboarding-welcome";
import Image from "@/components/ui/figma-image";
import Link from "@/components/ui/fixture-link";
import { StrokeLeftArrowIcon } from "@/components/icons";

import { Button } from "@/components/ui/button";
import { CheckboxSquare } from "@/components/ui/checkbox";
import { DateField } from "@/components/ui/date-field";
import { TextInput } from "@/components/ui/input";
import type {
  RequiredAgreement,
  SocialSignupContextResponse,
} from "@/data/auth/api-types";
import {
  AuthApiError,
  beginSocialAuthentication,
  completeSocialSignup,
  getCurrentSocialSignup,
  type SocialAuthProvider,
} from "@/data/auth/client";
import {
  COMPANY_INVITATION_HANDOFF_PATH,
  resolvePostAuthPath,
} from "@/lib/auth-redirect";
import { getAuthErrorMessage, socialProviderLabel } from "./auth-error-message";
import { localDate, normalizeSignupPhone, signupExpired, signupInputError } from "./signup-validation";
import { useAuthSession } from "./session/auth-session-provider";

type SocialSignupClientProps = {
  readonly returnTo: string;
  readonly flowId?: string;
  readonly errorCode?: string;
  /** 가입 주소의 공급자. 다시 시작할 때 같은 공급자 로그인으로 보낸다. */
  readonly provider?: SocialAuthProvider;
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

export function SocialSignupClient(props: SocialSignupClientProps) {
  return <SocialSignupAttempt key={`${props.flowId ?? "missing"}:${props.errorCode ?? ""}`} {...props} />;
}

function SocialSignupAttempt({
  flowId,
  returnTo,
  errorCode,
  provider = "google",
}: SocialSignupClientProps) {
  const label = socialProviderLabel(provider);
  const router = useRouter();
  const { acceptAuthentication } = useAuthSession();
  const attemptRef = useRef({ active: false, generation: 0, flowId });
  useEffect(() => {
    const attempt = attemptRef.current;
    attempt.active = true;
    attempt.generation++;
    return () => { attempt.active = false; attempt.generation++; };
  }, []);
  const [context, setContext] = useState<SocialSignupContextResponse | null>(null);
  const [loadingError, setLoadingError] = useState<string | null>(
    errorCode
      ? getAuthErrorMessage(errorCode, provider)
      : !flowId
        ? `가입 시도를 확인할 수 없어요. ${label} 로그인을 다시 시작해 주세요.`
        : null,
  );
  const [name, setName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [mobilePhone, setMobilePhone] = useState("");
  const [acceptedCodes, setAcceptedCodes] = useState<ReadonlySet<string>>(new Set());
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    if (!context || completed) return;
    const expires = Date.parse(context.expiresAt);
    if (!Number.isFinite(expires)) return;
    const timer = setTimeout(() => setLoadingError(getAuthErrorMessage("SOCIAL_SIGNUP_EXPIRED")), Math.max(0, expires - Date.now()));
    return () => clearTimeout(timer);
  }, [context, completed]);

  useEffect(() => {
    if (errorCode || !flowId) return;

    let active = true;
    void getCurrentSocialSignup(flowId)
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
            ? getAuthErrorMessage(error.code, provider)
            : getAuthErrorMessage(),
        );
      });

    return () => {
      active = false;
    };
  }, [errorCode, flowId, provider]);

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
    if (!context || !flowId || submitting) return;
    const attempt = attemptRef.current;
    const generation = attempt.generation;
    const isCurrentAttempt = () => attempt.active && attempt.generation === generation && attempt.flowId === flowId;

    const trimmedName = name.trim();
    if (signupExpired(context.expiresAt)) {
      setLoadingError(getAuthErrorMessage("SOCIAL_SIGNUP_EXPIRED"));
      return;
    }
    const inputError = signupInputError(name, birthDate, mobilePhone);
    if (inputError) {
      setSubmitError(inputError);
      return;
    }
    if (!allAccepted) {
      setSubmitError("필수 약관에 모두 동의해 주세요.");
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    try {
      const authentication = await completeSocialSignup(flowId, {
        name: trimmedName,
        ...(birthDate ? { birthDate } : {}),
        ...(mobilePhone.trim() ? { mobilePhone: normalizeSignupPhone(mobilePhone) } : {}),
        agreementAcceptances: context.requiredAgreements
          .filter((agreement) => acceptedCodes.has(agreement.code))
          .map(({ code, version }) => ({ code, version })),
      });
      if (!isCurrentAttempt()) return;
      acceptAuthentication(authentication);
      if (resolvePostAuthPath(returnTo) === COMPANY_INVITATION_HANDOFF_PATH) {
        router.replace(COMPANY_INVITATION_HANDOFF_PATH);
        return;
      }
      setCompleted(true);
      // A consumed signup flow must not remain as the return/reload destination.
      router.replace("/auth/company");
    } catch (error: unknown) {
      if (!isCurrentAttempt()) return;
      if (error instanceof AuthApiError && error.code === "SOCIAL_SIGNUP_AGREEMENT_MISMATCH") {
        // A 409 means the submitted versions are stale; keep profile inputs but obtain fresh consent.
        setAcceptedCodes(new Set());
        try {
          const latest = await getCurrentSocialSignup(flowId);
          if (!isCurrentAttempt()) return;
          if (!hasValidAgreementContract(latest.requiredAgreements)) {
            setLoadingError("필수 약관 정보를 확인할 수 없어요. 잠시 후 다시 시도해 주세요.");
          } else {
            setContext(latest);
            setSubmitError("필수 약관이 변경됐어요. 최신 약관을 확인하고 다시 동의해 주세요.");
          }
        } catch (cause) {
          if (!isCurrentAttempt()) return;
          setLoadingError(cause instanceof AuthApiError ? getAuthErrorMessage(cause.code, provider) : getAuthErrorMessage());
        }
        return;
      }
      if (error instanceof AuthApiError && (error.status === 410 || ["SOCIAL_SIGNUP_INVALID", "SOCIAL_SIGNUP_EXPIRED", "SOCIAL_IDENTITY_ALREADY_REGISTERED", "SOCIAL_SIGNUP_VERIFIED_EMAIL_REQUIRED"].includes(error.code ?? ""))) {
        setLoadingError(getAuthErrorMessage(error.code, provider));
        return;
      }
      setSubmitError(
        error instanceof AuthApiError
          ? error.code === "C001" ? "입력한 이름, 생년월일, 전화번호를 확인해 주세요." : getAuthErrorMessage(error.code, provider)
          : getAuthErrorMessage(),
      );
    } finally {
      if (isCurrentAttempt()) setSubmitting(false);
    }
  }

  if (completed) return <SignupCompleted name={name.trim()} />;

  if (loadingError) {
    return (
      <SignupStateCard
        description={loadingError}
        onRestart={() => beginSocialAuthentication(provider, returnTo)}
        restartLabel={`${label} 로그인 다시 시작`}
        title="회원가입을 이어갈 수 없어요"
      />
    );
  }

  if (!context) {
    return (
      <SignupStateCard
        description={`${label}에서 확인한 가입 정보를 불러오고 있어요.`}
        loading
        title="회원가입 준비 중"
      />
    );
  }

  return (
    <section className="w-full max-w-[640px] rounded-[20px] bg-white p-6 shadow-[inset_0_0_0_1px_var(--color-grayscale-200)] pr-[22px]">
      <Link href={`/auth?returnTo=${encodeURIComponent(returnTo)}`} className="mb-6 flex h-[22px] w-fit items-center gap-2 text-base font-medium leading-[22px] text-grayscale-600"><StrokeLeftArrowIcon className="size-4" />뒤로가기</Link>
      <h1 className="text-xl font-bold leading-7 text-grayscale-900">소셜 계정으로<br />메이트를 시작해볼까요?</h1>
      <form className="mt-6 space-y-4" onSubmit={submit}>
        <Field label="가입 이메일">
          <TextInput className="w-full" fieldClassName="!bg-grayscale-50 [&_input]:!text-grayscale-500" clearable={false} readOnly value={context.verifiedEmail} />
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
        <Field label="생년월일(선택)">
          <DateField
            label="생년월일"
            autoComplete="bday"
            className="h-12 w-full rounded-lg border border-grayscale-200 px-3 text-base font-medium leading-[22px] text-grayscale-800"
            min="1900-01-01"
            max={localDate()}
            onChange={setBirthDate}
            placeholder="생년월일을 선택해주세요."
            value={birthDate}
          />
        </Field>
        <Field label="휴대폰번호(선택)">
          <TextInput
            autoComplete="tel"
            className="w-full"
            inputMode="tel"
            maxLength={20}
            onValueChange={setMobilePhone}
            placeholder="휴대폰번호를 입력해주세요."
            value={mobilePhone}
          />
          <p className="mt-2 text-sm font-medium leading-5 text-grayscale-600">
            본인 확인용이 아니니 편하게 적어주세요!
          </p>
        </Field>

        <div className="!mt-[30px] bg-grayscale-50 p-6">
          <AgreementCheckbox
            checked={allAccepted}
            label="필수 약관에 모두 동의"
            onCheckedChange={toggleAll}
            strong
          />
          <div className="mb-4 mt-5 h-px bg-grayscale-200" />
          <div className="space-y-4">
            {[...context.requiredAgreements].sort((a, b) => Number(a.code === "TERMS_OF_SERVICE") - Number(b.code === "TERMS_OF_SERVICE")).map((agreement) => (
              <AgreementCheckbox
                checked={acceptedCodes.has(agreement.code)}
                key={`${agreement.code}:${agreement.version}`}
                label={`[필수] ${agreement.title.trim() || AGREEMENT_LABELS[agreement.code] || agreement.code} (${agreement.version})`}
                onCheckedChange={(accepted) => toggleAgreement(agreement, accepted)}
              />
            ))}
          </div>
          <p className="mt-4 type-caption-3 text-grayscale-600">현재 테스트 화면에는 약관 제목과 버전만 제공돼요. 약관 전문은 아직 제공되지 않습니다.</p>
        </div>

        {submitError ? (
          <p className="type-body-8 text-danger" role="alert">{submitError}</p>
        ) : null}

        <Button className="!mt-[30px] h-16 w-full rounded-2xl text-lg font-bold leading-[25px]" disabled={submitting || !name.trim() || !allAccepted} size="lg" type="submit">
          {submitting ? "가입 중..." : "메이트 시작하기"}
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
      <span className="mb-2 block text-base font-medium leading-[22px] text-grayscale-800">
        {label}{required ? <span className="text-primary-400">*</span> : null}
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
    <label className="flex cursor-pointer items-center gap-2">
      <CheckboxSquare ariaLabel={label} checked={checked} onCheckedChange={onCheckedChange} />
      <span className={strong ? "text-base font-bold leading-[22px] text-grayscale-800" : "text-sm font-medium leading-5 text-grayscale-600"}>
        {label}
      </span>
    </label>
  );
}

function SignupCompleted({ name }: { name: string }) {
  const choices = [
    { href: "/auth/company/register", icon: "company", title: "우리 회사 등록하기", description: "우리 회사를 등록하고\n메이트 서비스를 사용해요!", recommend: true },
    { href: "/auth/company/find", icon: "search_color", title: "기존 회사 찾기", description: "이미 메이트에 등록된 회사를\n찾고 통합 요청해요!" },
    { href: "/bids", icon: "mate", title: "메이트 시작하기", description: "회사 정보 입력 없이 바로\n입찰공고를 둘러볼 수 있어요!" },
  ];
  return (
    <section className="w-full max-w-[692px] rounded-[20px] bg-white p-6 shadow-[inset_0_0_0_1px_var(--color-grayscale-200)]">
      <h1 className="text-xl font-bold leading-7 text-grayscale-900">반가워요, {name}님!<br />메이트를 어떻게 시작할까요?</h1>
      <div className="mt-6 grid gap-[10px] sm:grid-cols-3">
        {choices.map(choice => <Link key={choice.href} href={choice.href} onClick={event => { if (choice.href === "/bids" && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) showOnboardingWelcome(); }} className="flex h-[234px] flex-col items-center rounded-3xl bg-grayscale-50 px-4 py-6 text-center hover:bg-grayscale-900 hover:text-white focus-visible:bg-grayscale-900 focus-visible:text-white">
          <span className={`h-7 shrink-0 rounded-md bg-primary-50 px-2 py-1 text-sm font-semibold leading-5 text-primary-400 ${choice.recommend ? "" : "invisible"}`}>메이트 추천</span>
          <Image src={`/icon/24dp/${choice.icon}.svg`} width={64} height={64} alt="" className="mt-2" />
          <strong className="mt-4 whitespace-nowrap text-base font-bold leading-[22px]">{choice.title}</strong>
          <p className="mt-2 whitespace-pre-line text-sm font-medium leading-5 text-grayscale-600">{choice.description}</p>
        </Link>)}
      </div>
    </section>
  );
}

function SignupStateCard({
  title,
  description,
  loading = false,
  onRestart,
  restartLabel = "Google 로그인 다시 시작",
}: {
  readonly title: string;
  readonly description: string;
  readonly loading?: boolean;
  readonly onRestart?: () => void;
  readonly restartLabel?: string;
}) {
  return (
    <section className="w-full max-w-[440px] rounded-2xl border border-grayscale-100 bg-white p-8 text-center shadow-[var(--shadow-floating)]">
      {loading ? (
        <span aria-hidden className="mx-auto mb-5 block size-9 animate-spin rounded-full border-4 border-primary-200 border-t-primary-400" />
      ) : null}
      <h1 className="type-heading-5 text-grayscale-900">{title}</h1>
      <p className="mt-3 type-body-8 text-grayscale-600">{description}</p>
      {onRestart ? (
        <Button className="mt-7" onClick={onRestart} size="lg">{restartLabel}</Button>
      ) : null}
    </section>
  );
}

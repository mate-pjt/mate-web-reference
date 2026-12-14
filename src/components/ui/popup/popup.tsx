'use client';

import Image from "next/image";
import { useRef, useState } from "react";

import { CheckIcon, CloseIcon } from "@/components/icons";
import { CheckboxCircle, CheckboxSquare } from "@/components/ui/checkbox";
import { Toggle } from "@/components/ui/toggle";
import FigmaImage from "@/components/ui/figma-image";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import { ActionButton } from "@/components/ui/reference-controls";

type PopupWidth = "basic" | "sm" | "md";
type PopupButtonTone = "primary" | "secondary" | "danger";

type PopupAction = {
    label: string;
    disabled?: boolean;
    tone?: PopupButtonTone;
    onClick?: () => void;
};

function mergeClasses(...classes: Array<string | false | null | undefined>) {
    return classes.filter(Boolean).join(" ");
}

function PopupShell({
    children,
    className,
    footer,
    width = "sm",
    ...props
}: React.HTMLAttributes<HTMLDivElement> & {
    footer?: React.ReactNode;
    width?: PopupWidth;
}) {
    return (
        <section
            className={mergeClasses(
                "flex flex-col items-start rounded-[24px]",
                width === "basic" && "w-[420px]",
                width === "sm" && "w-[458px]",
                width === "md" && "w-[640px]",
                className,
            )}
            {...props}
        >
            <div className="w-full rounded-t-[20px] border-x border-t border-grayscale-200 bg-white p-6">
                {children}
            </div>
            {footer && (
                <footer className="w-full rounded-b-[20px] border-x border-b border-grayscale-200 bg-white p-6">
                    {footer}
                </footer>
            )}
        </section>
    );
}

function PopupCloseButton({ onClick }: { onClick?: () => void }) {
    return (
        <button
            aria-label="닫기"
            className="inline-flex size-6 cursor-pointer items-center justify-center text-grayscale-700 hover:text-[#7C7F83]"
            onClick={onClick}
            type="button"
        >
            <CloseIcon aria-hidden className="size-6" focusable="false" />
        </button>
    );
}

function PopupHeader({ onClose }: { onClose?: () => void }) {
    return (
        <div className="flex w-full items-center justify-end">
            <PopupCloseButton onClick={onClose} />
        </div>
    );
}

function PopupTitle({ children }: { children: React.ReactNode }) {
    return <h2 className="whitespace-pre-line text-grayscale-800 type-heading-7">{children}</h2>;
}

function PopupActions({ actions }: { actions: PopupAction[] }) {
    return (
        <div className="flex w-full items-center gap-2">
            {actions.map((action) => (
                <PopupActionButton action={action} key={action.label} />
            ))}
        </div>
    );
}

function PopupActionButton({ action }: { action: PopupAction }) {
    const tone = action.tone ?? "primary";

    return (
        <button
            className={mergeClasses(
                "flex h-16 flex-1 items-center justify-center rounded-[16px] px-5 text-center type-heading-9",
                tone === "primary" && "bg-primary-400 text-white hover:bg-primary-500",
                tone === "secondary" && "bg-grayscale-50 text-grayscale-600 hover:bg-grayscale-100",
                tone === "danger" && "bg-danger-surface text-[#e65555] enabled:hover:bg-[#f4e4e5]",
                action.disabled ? "cursor-not-allowed opacity-40" : "cursor-pointer",
            )}
            disabled={action.disabled}
            onClick={action.onClick}
            type="button"
        >
            {action.label}
        </button>
    );
}

function StaticIcon({
    alt = "",
    className,
    size = 24,
    src,
}: {
    alt?: string;
    className?: string;
    size?: number;
    src: string;
}) {
    return (
        <Image
            alt={alt}
            aria-hidden={alt ? undefined : true}
            className={mergeClasses("shrink-0", className)}
            height={size}
            src={src}
            width={size}
        />
    );
}

function CheckBadge({ size = 80 }: { size?: number }) {
    return (
        <span
            className="inline-flex shrink-0 items-center justify-center rounded-full bg-primary-400 text-white"
            style={{ height: size, width: size }}
        >
            <CheckIcon aria-hidden className="size-11" focusable="false" />
        </span>
    );
}

function NoticeCard({
    children,
    title,
}: {
    children: React.ReactNode;
    title: string;
}) {
    return (
        <div className="flex w-full flex-col gap-4 rounded-[16px] bg-[#f8f9fa] p-6">
            <div className="flex items-center gap-1 text-grayscale-700 type-body-6">
                <StaticIcon size={20} src="/icon/24dp/important.svg" />
                {title}
            </div>
            <div className="text-grayscale-600 type-body-3">{children}</div>
        </div>
    );
}

function FieldDisplay({
    error,
    label,
    placeholder,
    suffix,
    value,
}: {
    error?: string;
    label: string;
    placeholder: string;
    suffix?: React.ReactNode;
    value?: string;
}) {
    return (
        <div className="flex w-full flex-col gap-2">
            <span className="text-grayscale-700 type-body-3">{label}</span>
            <div className="flex w-full flex-col gap-2">
                <div className="flex h-12 w-full items-center justify-between rounded-[8px] border border-grayscale-200 bg-white px-3">
                    <span
                        className={mergeClasses(
                            "min-w-0 truncate type-body-3",
                            value ? "text-grayscale-700" : "text-grayscale-500",
                        )}
                    >
                        {value || placeholder}
                    </span>
                    {suffix}
                </div>
                {error && <p className="pl-2 text-[#e65555] type-body-8">{error}</p>}
            </div>
        </div>
    );
}

export type BasicPopupProps = React.HTMLAttributes<HTMLDivElement> & {
    description?: string;
    onClose?: () => void;
    primaryAction?: PopupAction;
    secondaryAction?: PopupAction;
    title?: string;
};

export function BasicPopup({
    className,
    description = "서브텍스트",
    onClose,
    primaryAction = { label: "확인" },
    secondaryAction,
    title = "타이틀",
    ...props
}: BasicPopupProps) {
    const actions = secondaryAction
        ? [{ tone: "secondary" as const, ...secondaryAction }, primaryAction]
        : [primaryAction];

    return (
        <PopupShell
            className={className}
            footer={<PopupActions actions={actions} />}
            width="basic"
            {...props}
        >
            <div className="flex w-full flex-col gap-2.5">
                <PopupHeader onClose={onClose} />
                <div className="flex w-full flex-col items-center gap-[30px]">
                    <div className="flex w-full flex-col items-center gap-4 text-center">
                        <CheckBadge />
                        <div className="flex w-full flex-col gap-2 text-center">
                            <h2 className="text-grayscale-800 type-heading-7">{title}</h2>
                            <p className="text-grayscale-600 type-body-3">{description}</p>
                        </div>
                    </div>
                </div>
            </div>
        </PopupShell>
    );
}

export type AlarmPopupProps = React.HTMLAttributes<HTMLDivElement> & {
    defaultEnabled?: boolean;
    enabled?: boolean;
    onClose?: () => void;
    onEnabledChange?: (enabled: boolean) => void;
    onIgnore?: () => void;
    onSetAlarm?: () => void;
    primaryDisabled?: boolean;
};

export function AlarmPopup({
    className,
    defaultEnabled = false,
    enabled,
    onEnabledChange,
    onClose,
    onIgnore,
    onSetAlarm,
    primaryDisabled,
    ...props
}: AlarmPopupProps) {
    const [internalEnabled, setInternalEnabled] = useState(defaultEnabled);
    const checked = enabled ?? internalEnabled;
    const disabled = primaryDisabled ?? false;

    function handleCheckedChange(nextEnabled: boolean) {
        if (enabled === undefined) {
            setInternalEnabled(nextEnabled);
        }

        onEnabledChange?.(nextEnabled);
    }

    return (
        <PopupShell
            className={className}
            footer={
                <PopupActions
                    actions={[
                        { label: "다음에 하기", onClick: onIgnore, tone: "secondary" },
                        {
                            label: "알림 설정",
                            disabled,
                            onClick: onSetAlarm,
                        },
                    ]}
                />
            }
            width="sm"
            {...props}
        >
            <div className="flex w-full flex-col gap-2.5">
                <PopupHeader onClose={onClose} />
                <div className="flex w-full flex-col gap-6">
                    <PopupTitle>{"이 공고 놓치는 일 없게,\n메이트가 미리 알려드릴게요!"}</PopupTitle>
                    <div className="flex w-full flex-col gap-4">
                        <div className="flex w-full items-start justify-between">
                            <span className="text-grayscale-700 type-body-1">공고 알림받기</span>
                            <Toggle
                                ariaLabel="공고 알림받기"
                                checked={checked}
                                onCheckedChange={handleCheckedChange}
                            />
                        </div>
                        <div className="flex w-full flex-col gap-2">
                            <div className="rounded-[12px] bg-grayscale-50 p-4">
                                <div className="flex w-full items-start gap-4">
                                    <AlarmFeature icon="/icon/24dp/fix.svg" label="정정" />
                                    <AlarmFeature icon="/icon/24dp/siren.svg" label="마감" />
                                    <AlarmFeature icon="/icon/24dp/gold_trophy.svg" label="개찰완료" />
                                </div>
                            </div>
                            <ul className="list-disc pl-5 text-grayscale-600 type-body-7">
                                <li>알림이 오지 않는다면 마이페이지 &gt; 알림설정을 확인해 주세요.</li>
                                <li>나의 알림에서 모든 알림 관리가 가능합니다.</li>
                            </ul>
                        </div>
                    </div>
                </div>
            </div>
        </PopupShell>
    );
}

function AlarmFeature({ icon, label }: { icon: string; label: string }) {
    return (
        <div className="flex flex-1 items-center justify-center gap-1 text-grayscale-700 type-body-2">
            <StaticIcon size={24} src={icon} />
            {label}
        </div>
    );
}

export type CorrectionPopupProps = React.HTMLAttributes<HTMLDivElement> & {
    items?: Array<{ id: string; title: string; date: string }>;
    defaultSelectedId?: string;
    onClose?: () => void;
    selectedId?: string;
    onCancel?: () => void;
    onConfirm?: () => void;
    onSelectItem?: (id: string) => void;
};

const defaultCorrectionItems = [
    { id: "third", title: "3차 정정 공고", date: "2026.05.27" },
    { id: "second", title: "2차 정정 공고", date: "2026.05.24" },
    { id: "first", title: "1차 정정 공고", date: "2026.05.22" },
    { id: "origin", title: "최초공고", date: "2026.05.21" },
];

export function CorrectionPopup({
    className,
    items = defaultCorrectionItems,
    defaultSelectedId = "third",
    onClose,
    onCancel,
    onConfirm,
    onSelectItem,
    selectedId,
    ...props
}: CorrectionPopupProps) {
    const [internalSelectedId, setInternalSelectedId] = useState(defaultSelectedId);
    const activeSelectedId = selectedId ?? internalSelectedId;
    const hasSelection = Boolean(activeSelectedId);

    function handleSelect(itemId: string) {
        if (selectedId === undefined) {
            setInternalSelectedId(itemId);
        }

        onSelectItem?.(itemId);
    }

    return (
        <PopupShell
            className={className}
            footer={
                <PopupActions
                    actions={[
                        { label: "닫기", onClick: onCancel, tone: "secondary" },
                        {
                            label: "공고 확인하기",
                            disabled: !hasSelection,
                            onClick: onConfirm,
                        },
                    ]}
                />
            }
            width="sm"
            {...props}
        >
            <div className="flex w-full flex-col gap-2.5">
                <PopupHeader onClose={onClose} />
                <div className="flex w-full flex-col gap-6">
                    <PopupTitle>{"변경되기 전,\n공고들을 모아뒀어요!"}</PopupTitle>
                    <div className="h-[260px] overflow-hidden rounded-[12px] bg-grayscale-50 p-4">
                        <div className="flex flex-col gap-2">
                            {items.map((item) => (
                                <div
                                    className="flex h-14 w-full items-center justify-between rounded-[8px] bg-white p-4 shadow-[0_0_12px_#f1f3f5]"
                                    key={item.id}
                                    onClick={() => handleSelect(item.id)}
                                    role="button"
                                    tabIndex={0}
                                    onKeyDown={(event) => {
                                        if (event.key === "Enter" || event.key === " ") {
                                            event.preventDefault();
                                            handleSelect(item.id);
                                        }
                                    }}
                                >
                                    <div className="flex items-center gap-2">
                                        <CheckboxCircle
                                            active={item.id === activeSelectedId}
                                            ariaLabel={`${item.title} 선택`}
                                            onClick={() => handleSelect(item.id)}
                                        />
                                        <span className="text-grayscale-800 type-body-2">{item.title}</span>
                                    </div>
                                    <span className="text-grayscale-800 type-body-7">{item.date}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </PopupShell>
    );
}

export type UploadPopupProps = React.HTMLAttributes<HTMLDivElement> & {
    file?: {
        name: string;
        size: string;
    };
    onClose?: () => void;
    onCancel?: () => void;
    onConfirm?: () => void;
    onSelectFile?: () => void;
};

export function UploadPopup({
    className,
    file,
    onClose,
    onCancel,
    onConfirm,
    onSelectFile,
    ...props
}: UploadPopupProps) {
    const ready = Boolean(file);

    return (
        <PopupShell
            className={className}
            footer={
                <PopupActions
                    actions={[
                        { label: "닫기", onClick: onCancel, tone: "secondary" },
                        { label: "업로드 하기", disabled: !ready, onClick: onConfirm },
                    ]}
                />
            }
            width="md"
            {...props}
        >
            <div className="flex w-full flex-col gap-2.5">
                <PopupHeader onClose={onClose} />
                <div className="flex w-full flex-col gap-4">
                    <div className="rounded-[12px] bg-primary-100 p-5 text-primary-400 type-body-2">
                        조회된 정보와 일치하는지, 직인이 잘 보이는지 마지막으로 확인해 주세요!
                    </div>
                    <div className="flex w-full flex-col gap-2">
                        <UploadDropzone file={file} onSelectFile={onSelectFile} />
                    </div>
                    <NoticeCard title="확인해주세요!">
                        <div className="flex flex-col gap-4">
                            <ChecklistItem
                                description="- 정보가 바뀌었다면 최신본이 필요해요!"
                                title="최근에 발급받은 서류인가요?"
                            />
                            <ChecklistItem
                                description="- 귀퉁이가 잘리면 승인이 어려워요."
                                title="서류의 모든 면이 다 보이나요?"
                            />
                            <ChecklistItem
                                description="- 글자가 흐리면 확인이 어려워요."
                                title="글자가 흐릿하지 않고 선명한가요?"
                            />
                            <ChecklistItem
                                description="- 다른 확장명은 업로드가 되지않을 수 있어요!"
                                title="가급적 스캔한 PDF 파일을 추천드려요."
                            />
                        </div>
                    </NoticeCard>
                </div>
            </div>
        </PopupShell>
    );
}

function UploadDropzone({
    file,
    onSelectFile,
}: Pick<UploadPopupProps, "file"> & { onSelectFile?: () => void }) {
    if (!file) {
        return (
            <div className="flex w-full flex-col items-center rounded-[16px] border border-dashed border-grayscale-200 bg-grayscale-50 px-6 py-20 text-center">
                <div className="flex w-full flex-col items-center gap-6 px-20">
                    <div className="flex w-[292px] flex-col items-center gap-1">
                        <p className="text-grayscale-700 type-body-1">파일을 여기에 드롭하거나 클릭하여 선택하세요</p>
                        <p className="text-grayscale-600 type-body-7">PDF, JPG, PNG 파일만 업로드 가능 (최대 10MB)</p>
                    </div>
                    <button
                        onClick={onSelectFile}
                        className="rounded-[8px] bg-primary-400 px-4 py-2 text-white type-body-2"
                        type="button"
                    >
                        파일 선택
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="flex h-[290px] w-full flex-col justify-center rounded-[16px] border border-dashed border-grayscale-200 bg-grayscale-50 p-6">
            <div className="flex flex-1 flex-col gap-5">
                <div className="rounded-[8px] bg-white p-4 shadow-[0_0_12px_#f1f3f5]">
                    <div className="flex w-full items-center justify-between">
                        <div className="flex items-start gap-5">
                            <span className="size-10 rounded-[8px] bg-primary-300" />
                            <div className="w-[249px]">
                                <p className="truncate text-grayscale-800 type-body-2">{file.name}</p>
                                <p className="text-grayscale-600 type-body-7">{file.size}</p>
                            </div>
                        </div>
                        <CloseIcon aria-hidden className="size-6 text-grayscale-700" focusable="false" />
                    </div>
                </div>
                <div className="flex flex-1 flex-col items-center justify-center gap-1 px-20 text-center">
                    <CheckBadge size={36} />
                    <p className="text-grayscale-700 type-body-1">
                        서류 확인 준비 완료!
                        <br />
                        이제 1초 만에 회사 정보를 불러올게요.
                    </p>
                </div>
            </div>
        </div>
    );
}

function ChecklistItem({ description, title }: { description: string; title: string }) {
    return (
        <div className="flex items-start gap-1">
            <StaticIcon size={16} src="/icon/24dp/state.svg" />
            <div className="flex flex-col">
                <span className="text-grayscale-700 type-body-7">{title}</span>
                <span className="text-grayscale-600 type-caption-2">{description}</span>
            </div>
        </div>
    );
}

export type PasswordPopupState = "empty" | "filled" | "visible" | "error";

export type PasswordPopupProps = React.HTMLAttributes<HTMLDivElement> & {
    onClose?: () => void;
    state?: PasswordPopupState;
    currentPasswordValue?: string;
    newPasswordValue?: string;
    confirmPasswordValue?: string;
    onSubmit?: () => void;
};

export function PasswordPopup({
    className,
    onClose,
    currentPasswordValue,
    newPasswordValue,
    confirmPasswordValue,
    state = "empty",
    onSubmit,
    ...props
}: PasswordPopupProps) {
    const filled = state !== "empty";
    const visible = state === "visible" || state === "error";
    const error = state === "error";
    const disabled = state === "empty" || error;
    const currentPassword = filled ? currentPasswordValue : undefined;
    const nextPassword = filled ? newPasswordValue : undefined;
    const confirmPassword = filled ? confirmPasswordValue : undefined;

    return (
        <PopupShell
            className={className}
            footer={<PopupActions actions={[{ label: "변경하기", disabled, onClick: onSubmit }]} />}
            width="md"
            {...props}
        >
            <div className="flex w-full flex-col gap-2.5">
                <PopupHeader onClose={onClose} />
                <div className="flex w-full flex-col gap-6">
                    <PopupTitle>{"새로운 비밀번호를\n입력해주세요!"}</PopupTitle>
                    <div className="flex w-full flex-col gap-4">
                        <FieldDisplay
                            error={error ? "비밀번호를 확인해 주세요!" : undefined}
                            label="현재 비밀번호"
                            placeholder="지금 쓰고 있는 비밀번호를 입력해주세요."
                            value={currentPassword}
                        />
                        <FieldDisplay
                            error={error ? "8 ~ 16자리 이내, 영문, 숫자 포함 새로 사용할 비밀번호를 입력해주세요!" : undefined}
                            label="새 비밀번호"
                            placeholder="비밀번호를 입력해 주세요. (8 ~ 16자리 이내, 영문, 숫자 포함)"
                            value={nextPassword}
                        />
                        <FieldDisplay
                            error={error ? "비밀번호를 다시 확인해 주세요!" : undefined}
                            label="새 비밀번호 확인"
                            placeholder="비밀번호를 한 번 더 입력해주세요."
                            suffix={
                                visible ? (
                                    <span className="text-grayscale-600 type-body-7">보기</span>
                                ) : undefined
                            }
                            value={confirmPassword}
                        />
                    </div>
                </div>
            </div>
        </PopupShell>
    );
}

const withdrawalPhrase = "확인했어요";

export type WithdrawalConfirmPopupProps = React.HTMLAttributes<HTMLDivElement> & {
    dialog?: boolean;
    busy?: boolean;
    error?: React.ReactNode;
    defaultChecked?: boolean;
    defaultConfirmation?: string;
    checked?: boolean;
    onClose?: () => void;
    onCheckedChange?: (checked: boolean) => void;
    onCancel?: () => void;
    onConfirm?: (value: { acknowledged: true; confirmation: typeof withdrawalPhrase }) => void;
};

export function WithdrawalConfirmPopup({
    dialog = false,
    busy = false,
    error,
    checked,
    defaultChecked = false,
    defaultConfirmation = "",
    className,
    onClose,
    onCheckedChange,
    onCancel,
    onConfirm,
    ...props
}: WithdrawalConfirmPopupProps) {
    const [internalChecked, setInternalChecked] = useState(defaultChecked);
    const agreed = checked ?? internalChecked;
    const [confirmation, setConfirmation] = useState(agreed ? defaultConfirmation : "");
    const input = useRef<HTMLInputElement>(null);

    function handleCheckedChange(nextChecked: boolean) {
        if (checked === undefined) setInternalChecked(nextChecked);
        if (!nextChecked) setConfirmation("");
        onCheckedChange?.(nextChecked);
    }

    const title = "사장님! 메이트 탈퇴를\n원하시나요?";
    const content = (
        <div className="flex flex-col gap-6 text-base font-medium leading-[22px] text-grayscale-700">
            <div className="rounded-2xl bg-[#f8f9fa] p-6">
                <p className="mb-4 flex items-center gap-1 text-sm font-semibold leading-5">
                    <FigmaImage loading="eager" src="/icon/24dp/important.svg" width={20} height={20} alt="" />
                    탈퇴 전 확인해 주세요!
                </p>
                <ul className="relative top-px list-disc pl-6 text-grayscale-600 marker:text-xs">
                    <li>마이페이지 내 회원님의 모든 정보가 삭제돼요.</li>
                    <li>탈퇴 시 모든 데이터는 복구가 불가능해요.</li>
                </ul>
            </div>
            <label className="flex w-fit cursor-pointer items-center gap-2">
                <CheckboxSquare
                    ariaLabel="상기내용을 확인했어요."
                    className="[&>span]:border-2"
                    checked={agreed}
                    disabled={busy}
                    onCheckedChange={handleCheckedChange}
                />
                <span className="relative top-px">상기내용을 확인했어요.</span>
            </label>
            <div className="relative h-12">
                {agreed && (
                    <input
                        ref={input}
                        aria-label="탈퇴 확인 문구"
                        autoComplete="off"
                        className="h-full w-full rounded-lg bg-white pl-3 pr-10 placeholder:text-grayscale-500 inset-ring inset-ring-grayscale-200 outline-none focus:inset-ring-primary-400"
                        value={confirmation}
                        disabled={busy}
                        onChange={event => setConfirmation(event.target.value)}
                        placeholder="‘확인했어요’를 입력해 주세요."
                    />
                )}
                {agreed && confirmation && (
                    <button
                        aria-label="입력값 지우기"
                        disabled={busy}
                        type="button"
                        onClick={() => { setConfirmation(""); input.current?.focus(); }}
                        className="absolute right-3 top-3.5 size-5"
                    >
                        <Image src="/icon/24dp/close_circle.svg" width={20} height={20} alt="" />
                    </button>
                )}
            </div>
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        </div>
    );
    const footer = (
        <>
            <PopupActionButton action={{
                label: busy ? "탈퇴 처리 중…" : "탈퇴하기",
                tone: "danger",
                disabled: busy || !agreed || confirmation !== withdrawalPhrase,
                onClick: () => {
                    if (!busy && agreed && confirmation === withdrawalPhrase) onConfirm?.({ acknowledged: agreed, confirmation });
                },
            }} />
            <PopupActionButton action={{ label: "계속 이용하기", disabled: busy, onClick: onCancel }} />
        </>
    );

    if (dialog) {
        return (
            <ReferenceDialog
                variant="form"
                title={title}
                titleClassName="text-[#343a40]!"
                panelClassName="rounded-[20px]! inset-ring inset-ring-grayscale-200 [&>button]:text-grayscale-700 [&>div:last-child>button]:pb-0.5"
                onClose={() => { if (!busy) onClose?.(); }}
                footer={footer}
            >
                {content}
            </ReferenceDialog>
        );
    }
    return (
        <PopupShell className={className} footer={<div className="flex w-full gap-2">{footer}</div>} {...props}>
            <PopupHeader onClose={onClose} />
            <h2 className="mt-2.5 mb-6 whitespace-pre-line text-[#343a40] type-heading-7">{title}</h2>
            {content}
        </PopupShell>
    );
}

export type WithdrawalEmailPopupStep =
    | "email"
    | "emailSent"
    | "emailError"
    | "codeReady"
    | "codeInput"
    | "codeError"
    | "codeVerified";

export type EmailVerificationPopupProps = React.HTMLAttributes<HTMLDivElement> & {
    busy?: boolean;
    code: string;
    email: string;
    error?: string;
    onAction: () => void;
    onClose: () => void;
    onCodeChange: (code: string) => void;
    onEmailChange: (email: string) => void;
    onResend?: () => void;
    panelClassName?: string;
    primaryDisabled?: boolean;
    remainingTime?: string;
    resendDisabled?: boolean;
    step: "email" | "code";
};

/** 이메일 주소 입력과 4자리 인증번호 확인에 공통으로 쓰는 실제 입력 팝업이다. */
export function EmailVerificationPopup({
    busy = false,
    className,
    code,
    email,
    error,
    onAction,
    onClose,
    onCodeChange,
    onEmailChange,
    onResend,
    panelClassName,
    primaryDisabled = false,
    remainingTime = "03:00",
    resendDisabled = false,
    step,
    ...props
}: EmailVerificationPopupProps) {
    const codeStep = step === "code";

    return (
        <ReferenceDialog
            variant="form"
            wide={!codeStep}
            panelClassName={`inset-ring inset-ring-grayscale-200 [&>button]:text-grayscale-700 ${codeStep ? "rounded-[20px]!" : "rounded-b-[20px]!"} ${panelClassName ?? ""}`}
            title={"알림 받을 사장님의\n이메일을 적어주세요!"}
            titleClassName="text-[#343a40]!"
            onClose={() => { if (!busy) onClose(); }}
            footer={<ActionButton disabled={busy || primaryDisabled} onClick={onAction}>{busy ? "처리 중" : codeStep ? "인증하기" : "인증번호 보내기"}</ActionButton>}
        >
                <div className={className} {...props}>
                    {codeStep ? (
                        <VerificationCodePanel
                            code={code}
                            disabled={busy}
                            error={error}
                            onCodeChange={onCodeChange}
                            onResend={onResend}
                            remainingTime={remainingTime}
                            resendDisabled={resendDisabled || busy}
                        />
                    ) : (
                        <label className="flex min-h-[106px] w-full flex-col gap-2 text-base font-medium leading-[22px] text-grayscale-700">
                            이메일
                            <span className="relative block">
                            <input
                                aria-label="알림 수신 이메일 주소"
                                autoComplete="email"
                                maxLength={254}
                                className="h-12 w-full rounded-[8px] border border-grayscale-200 bg-white pl-[11px] pr-10 text-base font-medium leading-[22px] text-grayscale-700 placeholder:text-grayscale-500 outline-none focus:border-primary-400"
                                disabled={busy}
                                onChange={(event) => onEmailChange(event.target.value)}
                                placeholder="알림 받을 이메일 주소를 입력해 주세요."
                                type="email"
                                value={email}
                            />
                            {email && !busy ? <button aria-label="이메일 지우기" type="button" onClick={() => onEmailChange("")} className="absolute right-3 top-3.5 size-5"><Image src="/icon/24dp/close_circle.svg" width={20} height={20} alt="" /></button> : null}
                            </span>
                            {error ? <span className="pl-2 text-sm font-normal leading-5 text-[#e65555]">{error}</span> : null}
                        </label>
                    )}
                </div>
        </ReferenceDialog>
    );
}

export type WithdrawalEmailPopupProps = React.HTMLAttributes<HTMLDivElement> & {
    code?: string;
    email?: string;
    onClose?: () => void;
    onAction?: () => void;
    onResend?: () => void;
    remainingTime?: string;
    step?: WithdrawalEmailPopupStep;
};

export function WithdrawalEmailPopup({
    className,
    code = "",
    email,
    onClose,
    onAction,
    onResend,
    remainingTime = "02 :59",
    step = "email",
    ...props
}: WithdrawalEmailPopupProps) {
    const codeStep = step.startsWith("code");
    const verified = step === "codeVerified";
    const normalizedCode = code.replace(/\D/g, "").slice(0, 4);
    const codeInputStep = step === "codeInput" || step === "codeError";
    const hasCompleteCode = normalizedCode.length === 4;
    const primaryEnabled = step === "emailSent" || verified || (codeInputStep && hasCompleteCode);

    return (
        <PopupShell
            className={className}
            footer={
                <PopupActions
                    actions={[
                        {
                            label: codeStep ? "인증하기" : "인증번호 보내기",
                            disabled: !primaryEnabled,
                            onClick: onAction,
                        },
                    ]}
                />
            }
            width={codeStep ? "sm" : "md"}
            {...props}
        >
            <div className="flex w-full flex-col gap-2.5">
                <PopupHeader onClose={onClose} />
                <div className="flex w-full flex-col gap-6">
                    <PopupTitle>
                        {codeStep
                            ? "메일로 보낸 인증번호\n4자리를 입력해 주세요!"
                            : "알림 받을 사장님의\n이메일을 적어주세요!"}
                    </PopupTitle>
                    {codeStep ? (
                        <VerificationCodePanel
                            code={step === "codeReady" ? "" : code}
                            error={step === "codeError"}
                            remainingTime={remainingTime}
                            onResend={onResend}
                        />
                    ) : (
                        <FieldDisplay
                            error={step === "emailError" ? "이메일 주소를 다시 확인해 주세요!" : undefined}
                            label="이메일"
                            placeholder="알림 받을 이메일 주소 입력해 주세요."
                            suffix={email ? <CloseIcon aria-hidden className="size-5 text-grayscale-600" focusable="false" /> : undefined}
                            value={email}
                        />
                    )}
                </div>
            </div>
        </PopupShell>
    );
}

function VerificationCodePanel({
    code,
    disabled = false,
    error,
    onCodeChange,
    remainingTime,
    onResend,
    resendDisabled = false,
}: {
    code: string;
    disabled?: boolean;
    error?: boolean | string;
    onCodeChange?: (code: string) => void;
    remainingTime: string;
    onResend?: () => void;
    resendDisabled?: boolean;
}) {
    const normalizedCode = code.replace(/\D/g, "").slice(0, 4);
    const digits = Array.from({ length: 4 }, (_, index) => normalizedCode[index] || "");

    return (
        <div className="flex w-full flex-col gap-2">
            <p className="text-base font-medium leading-[22px] text-grayscale-600">
                입력하신 메일 주소로 인증번호를 보내드렸어요!
            </p>
            <div className="flex w-full flex-col gap-2">
                <div className="relative flex w-full gap-2">
                    {onCodeChange ? (
                        <input
                            aria-label="이메일 인증번호 4자리"
                            autoComplete="one-time-code"
                            disabled={disabled}
                            className="absolute inset-0 z-10 cursor-text opacity-0"
                            inputMode="numeric"
                            maxLength={4}
                            onChange={(event) => onCodeChange(event.target.value.replace(/\D/g, "").slice(0, 4))}
                            pattern="[0-9]*"
                            value={normalizedCode}
                        />
                    ) : null}
                    {digits.map((digit, index) => (
                        <div
                            className="flex h-24 flex-1 items-center justify-center rounded-[16px] border border-grayscale-200 bg-white text-center text-[26px] font-bold leading-9 text-grayscale-900"
                            key={`${digit}-${index}`}
                        >
                            <span className={onCodeChange ? "text-grayscale-700" : ""}>{digit}</span>
                        </div>
                    ))}
                </div>
                <div className="flex min-h-5 w-full items-start justify-between gap-2 pl-2">
                    <p role={error ? "alert" : undefined} className="min-w-0 break-keep wrap-anywhere text-sm font-normal leading-5 text-[#e65555]">
                        {error === true ? "인증번호를 다시 확인해 주세요!" : error}
                    </p>
                    <span className="shrink-0 whitespace-nowrap text-sm font-semibold leading-5 text-primary-400">{remainingTime}</span>
                </div>
            </div>
            <div className="relative left-2 flex w-full justify-center pt-2 text-center text-sm font-medium leading-5 text-grayscale-600">
                인증번호가 안 오나요?&nbsp;
                <button className="underline disabled:cursor-not-allowed disabled:no-underline disabled:opacity-50" disabled={resendDisabled} onClick={onResend} type="button">
                    재전송
                </button>
            </div>
        </div>
    );
}

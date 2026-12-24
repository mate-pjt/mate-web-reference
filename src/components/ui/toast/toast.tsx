"use client";

import Image from "next/image";
import { Toaster as SonnerToaster, toast as sonnerToast } from "sonner";

const DEFAULT_TOAST_DURATION = 3000;
const TOASTER_ID = "mate-toast";

let activeToastId: number | string | undefined;

export type ShowToastOptions = {
  duration?: number;
  bottomOffset?: number;
  backgroundColor?: string;
  icon?: "check" | "celebration";
};

function ToastContent({ message, icon, backgroundColor }: { message: string; icon: "check" | "celebration"; backgroundColor?: string }) {
  return (
    <div style={{ backgroundColor }} className="pointer-events-auto mx-auto flex min-h-14 w-fit max-w-[calc(100vw-32px)] items-center gap-2 rounded-2xl bg-grayscale-900 px-4 py-2.5 font-sans text-basic-white">
      <Image
        alt=""
        aria-hidden
        className="size-8 shrink-0"
        height={32}
        src={icon === "celebration" ? "/icon/figma/confetti-toast.png" : "/icon/24dp/check_circle.svg"}
        unoptimized
        width={32}
      />
      <span className="min-w-0 text-lg font-bold leading-[25px]">{message}</span>
    </div>
  );
}

function clearActiveToast(toastId: number | string) {
  if (activeToastId === toastId) {
    activeToastId = undefined;
  }
}

export function showToast(message: string, { duration = DEFAULT_TOAST_DURATION, bottomOffset = 50, icon = "check", backgroundColor }: ShowToastOptions = {}) {
  if (activeToastId !== undefined) {
    sonnerToast.dismiss(activeToastId);
  }

  activeToastId = sonnerToast.custom(() => <ToastContent message={message} icon={icon} backgroundColor={backgroundColor} />, {
    duration,
    onAutoClose: (closedToast) => clearActiveToast(closedToast.id),
    onDismiss: (dismissedToast) => clearActiveToast(dismissedToast.id),
    toasterId: TOASTER_ID,
    unstyled: true,
    style: { bottom: bottomOffset - 50 },
  });
}

export function ToastViewport() {
  return (
    <SonnerToaster
      className="pointer-events-none [--width:calc(100vw-32px)]!"
      closeButton={false}
      customAriaLabel="알림"
      duration={DEFAULT_TOAST_DURATION}
      expand={false}
      id={TOASTER_ID}
      mobileOffset={{ bottom: 50, left: 16, right: 16 }}
      offset={{ bottom: 50 }}
      position="bottom-center"
      swipeDirections={["bottom"]}
      toastOptions={{
        className: "w-full! data-[visible=false]:!opacity-0 data-[visible=false]:!transition-none",
        unstyled: true,
      }}
      visibleToasts={1}
    />
  );
}

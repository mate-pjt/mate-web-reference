"use client";

import { useEffect, useRef, useState } from "react";
import { CompanyTeamApiError, uploadAccountProfilePhoto } from "@/data/company-team/client";
import { ProfilePhotoError } from "@/data/company-profile/profile-photo";

type PhotoState = { status: "idle" | "uploading" | "saved" } | { status: "failed"; message: string };

function photoError(error: unknown): string {
  if (error instanceof ProfilePhotoError) return error.message;
  if (error instanceof CompanyTeamApiError) {
    switch (error.code) {
      case "ACCOUNT_PROFILE_PHOTO_TYPE_NOT_ALLOWED": return "JPG 또는 PNG 파일만 올릴 수 있어요.";
      case "ACCOUNT_PROFILE_PHOTO_TOO_LARGE": return "5MB 이하 파일만 올릴 수 있어요.";
      case "ACCOUNT_PROFILE_PHOTO_UPLOAD_INVALID": return "올린 사진을 확인하지 못했어요. 다시 올려 주세요.";
      case "COMPANY_DOCUMENT_STORAGE_UNAVAILABLE": return "사진 저장소를 이용할 수 없어요. 잠시 뒤 다시 시도해 주세요.";
      case "AUTHENTICATION_ACCOUNT_NOT_ACTIVE":
      case "AC003": return "현재 계정으로 사진을 바꿀 수 없어요.";
    }
    if (error.status === 401) return "로그인한 뒤 다시 시도해 주세요.";
  }
  return "사진 변경 결과를 확인하지 못했어요. 다시 시도해 주세요.";
}

export function AccountPhotoEditor({ accessToken, onSaved }: {
  accessToken: string;
  onSaved: (profileImageUrl: string) => void;
}) {
  const [state, setState] = useState<PhotoState>({ status: "idle" });
  const current = useRef<AbortController | null>(null);
  useEffect(() => () => current.current?.abort(), []);
  const uploading = state.status === "uploading";

  async function upload(file: File) {
    if (current.current) return;
    const controller = new AbortController();
    current.current = controller;
    setState({ status: "uploading" });
    try {
      const url = await uploadAccountProfilePhoto(accessToken, file, controller.signal);
      if (controller.signal.aborted) return;
      onSaved(url);
      setState({ status: "saved" });
    } catch (error) {
      if (!controller.signal.aborted) setState({ status: "failed", message: photoError(error) });
    } finally {
      current.current = null;
    }
  }

  return <div className="ml-auto flex max-w-56 shrink-0 flex-col items-end gap-2">
    <label className="flex h-12 cursor-pointer items-center rounded-xl bg-grayscale-50 px-[18px] text-base font-semibold leading-[22px] focus-within:ring-2 has-disabled:cursor-wait">
      {uploading ? "사진 올리는 중…" : "사진 바꾸기"}
      <input className="sr-only" type="file" accept="image/png,image/jpeg" disabled={uploading}
        onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void upload(file);
        }} />
    </label>
    {state.status === "failed" && <p role="alert" className="text-right text-sm text-grayscale-700">{state.message}</p>}
    {state.status === "saved" && <p role="status" className="text-sm text-grayscale-700">사진을 바꿨어요.</p>}
  </div>;
}

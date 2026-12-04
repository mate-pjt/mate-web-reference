/** Mirrors the public signup contract; the server remains authoritative. */
export function signupInputError(name: string, birthDate: string, mobilePhone: string, today = localDate()): string | null {
  const trimmedName = name.trim();
  if (!trimmedName) return "이름을 입력해 주세요.";
  if (trimmedName.length > 50 || /[\u0000-\u001f\u007f-\u009f]/.test(trimmedName)) return "이름은 제어 문자 없이 50자 이내로 입력해 주세요.";
  if (birthDate) {
    const date = new Date(`${birthDate}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== birthDate || birthDate < "1900-01-01" || birthDate > today) return "생년월일은 1900년 1월 1일부터 오늘까지의 날짜로 입력해 주세요.";
  }
  if (mobilePhone.trim() && !/^(010\d{8}|02\d{7,8}|0[3-6]\d{8,9})$/.test(normalizeSignupPhone(mobilePhone))) return "전화번호 형식을 확인해 주세요. 예: 010-1234-5678";
  return null;
}

export function normalizeSignupPhone(value: string): string { return value.replace(/[-\s]/g, ""); }

export function localDate(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function signupExpired(expiresAt: string, now = Date.now()): boolean {
  const expires = Date.parse(expiresAt);
  return Number.isFinite(expires) && expires <= now;
}

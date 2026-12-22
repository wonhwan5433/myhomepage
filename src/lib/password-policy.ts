/**
 * 비밀번호 복잡도 정책
 * - 최소 8자리 이상
 * - 영문자 1개 이상
 * - 숫자 1개 이상
 * - 특수문자 1개 이상
 */
export interface PasswordRuleChecks {
  hasMinLength: boolean;
  hasLetter: boolean;
  hasNumber: boolean;
  hasSpecial: boolean;
  allRulesMet: boolean;
}

export function getPasswordRuleChecks(password: string): PasswordRuleChecks {
  const pwd = typeof password === 'string' ? password : '';
  const hasMinLength = pwd.length >= 8;
  const hasLetter = /[a-zA-Z]/.test(pwd);
  const hasNumber = /\d/.test(pwd);
  const hasSpecial = /[^a-zA-Z0-9]/.test(pwd);
  return {
    hasMinLength,
    hasLetter,
    hasNumber,
    hasSpecial,
    allRulesMet: hasMinLength && hasLetter && hasNumber && hasSpecial,
  };
}

export function validatePassword(password: string): boolean {
  return getPasswordRuleChecks(password).allRulesMet;
}

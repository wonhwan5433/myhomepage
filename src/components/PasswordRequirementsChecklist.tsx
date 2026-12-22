'use client';

import { CheckCircle2, Circle, AlertCircle } from 'lucide-react';
import { getPasswordRuleChecks } from '@/lib/password-policy';

/** 비밀번호 복잡도 4가지 규칙 실시간 체크리스트 */
export function PasswordRulesIndicator({ password }: { password: string }) {
  const checks = getPasswordRuleChecks(password);
  const rules = [
    { key: 'len', label: '8자 이상', met: checks.hasMinLength },
    { key: 'letter', label: '영문 포함', met: checks.hasLetter },
    { key: 'num', label: '숫자 포함', met: checks.hasNumber },
    { key: 'special', label: '특수문자 포함', met: checks.hasSpecial },
  ];

  return (
    <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-1.5">
      {rules.map((rule) => (
        <div
          key={rule.key}
          className={`flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-md border transition-colors ${
            rule.met
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-slate-50 text-slate-500 border-slate-200'
          }`}
        >
          {rule.met ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          ) : (
            <Circle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          )}
          <span>{rule.label}</span>
        </div>
      ))}
    </div>
  );
}

/** 비밀번호 재입력 일치 여부 실시간 안내 */
export function PasswordMatchIndicator({
  password,
  passwordConfirm,
}: {
  password: string;
  passwordConfirm: string;
}) {
  if (!passwordConfirm) return null;
  const isMatching = password.length > 0 && password === passwordConfirm;

  return (
    <p
      className={`mt-1.5 text-xs font-medium flex items-center gap-1 ${
        isMatching ? 'text-emerald-600' : 'text-rose-600'
      }`}
    >
      {isMatching ? (
        <>
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>비밀번호가 일치합니다.</span>
        </>
      ) : (
        <>
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>비밀번호가 일치하지 않습니다.</span>
        </>
      )}
    </p>
  );
}

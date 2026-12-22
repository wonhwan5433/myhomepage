'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ArrowRight,
  AlertCircle,
} from 'lucide-react';
import { getPasswordRuleChecks, validatePassword } from '@/lib/password-policy';
import {
  PasswordRulesIndicator,
  PasswordMatchIndicator,
} from '@/components/PasswordRequirementsChecklist';

function CustomerResetPasswordContent() {
  const searchParams = useSearchParams();
  const tokenHash = searchParams.get('token_hash') || '';

  const [accessToken, setAccessToken] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [resultMsg, setResultMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const { allRulesMet } = getPasswordRuleChecks(password);
  const isMatching = password.length > 0 && password === passwordConfirm;

  useEffect(() => {
    if (typeof window === 'undefined' || !window.location.hash) return;
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const token = hashParams.get('access_token') || '';
    if (token) setAccessToken(token);
  }, []);

  const hasValidEntryToken = Boolean(tokenHash || accessToken);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResultMsg(null);

    if (!validatePassword(password)) {
      setResultMsg({
        type: 'error',
        text: '비밀번호는 영문, 숫자, 특수문자를 포함하여 8자 이상이어야 합니다.',
      });
      return;
    }
    if (password !== passwordConfirm) {
      setResultMsg({ type: 'error', text: '새 비밀번호가 일치하지 않습니다.' });
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch('/api/customer-auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'reset-password-with-token',
          tokenHash,
          accessToken,
          newPassword: password,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setResultMsg({
          type: 'error',
          text: data.error || '비밀번호 변경에 실패했습니다. 링크를 다시 요청해 주세요.',
        });
      } else {
        setResultMsg({
          type: 'success',
          text: data.message || '새 비밀번호가 안전하게 저장되었습니다.',
        });
      }
    } catch {
      setResultMsg({ type: 'error', text: '네트워크 오류가 발생했습니다. 다시 시도해 주세요.' });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-sm">
          <KeyRound className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-2xl font-extrabold text-slate-900">
          단골 계정 새 비밀번호 설정
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          안전한 쇼핑몰 이용을 위해 새로운 비밀번호를 설정해 주세요.
        </p>
      </div>

      <div className="mt-7 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-6 shadow-xl rounded-3xl sm:px-10 border border-slate-200">
          {resultMsg?.type === 'success' ? (
            <div className="space-y-6 text-center">
              <div className="mx-auto w-14 h-14 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8 text-emerald-600" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-lg font-extrabold text-slate-900">비밀번호 변경 완료</h2>
                <p className="text-sm text-slate-600">{resultMsg.text}</p>
              </div>
              <Link
                href="/"
                className="w-full inline-flex items-center justify-center gap-1.5 py-3 px-4 rounded-xl text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 transition-colors"
              >
                <span>쇼핑몰로 돌아가 로그인하기</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ) : !hasValidEntryToken ? (
            <div className="space-y-5 text-center">
              <div className="mx-auto w-12 h-12 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center">
                <AlertCircle className="w-6 h-6 text-amber-600" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-base font-extrabold text-slate-900">
                  재설정 인증 링크가 필요합니다
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  이메일 또는 매장에서 전달받은 비밀번호 재설정 링크를 통해 접속해 주세요.
                </p>
              </div>
              <Link
                href="/"
                className="w-full inline-flex items-center justify-center gap-1.5 py-3 px-4 rounded-xl text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 transition-colors"
              >
                <span>쇼핑몰 홈으로 이동</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ) : (
            <form className="space-y-5" onSubmit={handleSubmit}>
              <div>
                <label className="block text-sm font-medium text-slate-700" htmlFor="password">
                  새 비밀번호
                </label>
                <div className="mt-1 relative">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="새로운 비밀번호를 입력하세요"
                    className="appearance-none block w-full px-3.5 py-3 border border-slate-300 rounded-xl shadow-xs placeholder-slate-400 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm pr-10"
                  />
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
                <PasswordRulesIndicator password={password} />
              </div>

              <div>
                <label
                  className="block text-sm font-medium text-slate-700"
                  htmlFor="passwordConfirm"
                >
                  새 비밀번호 확인
                </label>
                <div className="mt-1 relative">
                  <input
                    id="passwordConfirm"
                    type={showConfirm ? 'text' : 'password'}
                    required
                    value={passwordConfirm}
                    onChange={(e) => setPasswordConfirm(e.target.value)}
                    placeholder="비밀번호를 다시 한 번 입력하세요"
                    className="appearance-none block w-full px-3.5 py-3 border border-slate-300 rounded-xl shadow-xs placeholder-slate-400 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm pr-10"
                  />
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setShowConfirm((v) => !v)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600"
                  >
                    {showConfirm ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
                <PasswordMatchIndicator password={password} passwordConfirm={passwordConfirm} />
              </div>

              {resultMsg?.type === 'error' && (
                <div className="p-3.5 text-sm rounded-xl bg-rose-50 text-rose-700 border border-rose-200">
                  {resultMsg.text}
                </div>
              )}

              <button
                type="submit"
                disabled={isLoading || !allRulesMet || !isMatching}
                className="w-full flex justify-center py-3 px-4 rounded-xl shadow-xs text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-45 transition-colors cursor-pointer"
              >
                {isLoading ? <Loader2 className="animate-spin h-5 w-5" /> : '새 비밀번호 저장하기'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export default function CustomerResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-slate-500" />
        </div>
      }
    >
      <CustomerResetPasswordContent />
    </Suspense>
  );
}

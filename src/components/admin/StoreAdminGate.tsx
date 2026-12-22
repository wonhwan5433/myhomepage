'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  PasswordMatchIndicator,
  PasswordRulesIndicator,
} from '@/components/PasswordRequirementsChecklist';
import { validatePassword } from '@/lib/password-policy';

export const STORE_ADMIN_LOGOUT_EVENT = 'gdr-store-admin-logout';

interface StoreAdminAuthStatus {
  authenticated: boolean;
  needsInitialSetup: boolean;
  isHubWorkspace: boolean;
  supabaseConnected: boolean;
  hasPassword: boolean;
  hasStoreKeyFallback: boolean;
}

interface StoreAdminGateProps {
  children: React.ReactNode;
  homeHref?: string;
  title?: string;
  subtitle?: string;
}

export function StoreAdminGate({
  children,
  homeHref = '/',
  title = '스토어 관리자실 로그인',
  subtitle = '내 브랜드 쇼핑몰과 고객 DB는 스토어 운영자(사용자) 본인만 접근할 수 있습니다.',
}: StoreAdminGateProps) {
  const [checking, setChecking] = useState(true);
  const [status, setStatus] = useState<StoreAdminAuthStatus>({
    authenticated: false,
    needsInitialSetup: false,
    isHubWorkspace: false,
    supabaseConnected: false,
    hasPassword: true,
    hasStoreKeyFallback: false,
  });

  const [loginMode, setLoginMode] = useState<'password' | 'email'>('password');
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPw, setShowPw] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const fetchAuthStatus = useCallback(async () => {
    try {
      const res = await fetch(`/api/store-admin-auth?t=${Date.now()}`, {
        cache: 'no-store',
      });
      const data = await res.json();
      setStatus({
        authenticated: Boolean(data?.authenticated),
        needsInitialSetup: Boolean(data?.needsInitialSetup),
        isHubWorkspace: Boolean(data?.isHubWorkspace),
        supabaseConnected: Boolean(data?.supabaseConnected),
        hasPassword: data?.hasPassword !== false,
        hasStoreKeyFallback: Boolean(data?.hasStoreKeyFallback),
      });
    } catch {
      setStatus((prev) => ({ ...prev, authenticated: false }));
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    fetchAuthStatus();
    const handleLogoutEvent = () => {
      setPassword('');
      setError('');
      setStatus((prev) => ({ ...prev, authenticated: false }));
      void fetchAuthStatus();
    };
    window.addEventListener(STORE_ADMIN_LOGOUT_EVENT, handleLogoutEvent);
    return () => {
      window.removeEventListener(STORE_ADMIN_LOGOUT_EVENT, handleLogoutEvent);
    };
  }, [fetchAuthStatus]);

  const handleInitialSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validatePassword(newPassword)) {
      setError('비밀번호는 영문, 숫자, 특수문자를 포함하여 8자 이상이어야 합니다.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('비밀번호 확인 값이 일치하지 않습니다.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/store-admin-auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'setup-initial-password',
          newPassword,
          rememberMe,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setError(data?.error || '최초 비밀번호 설정 중 오류가 발생했습니다.');
        return;
      }
      setNewPassword('');
      setConfirmPassword('');
      await fetchAuthStatus();
    } catch {
      setError('서버 통신 중 오류가 발생했습니다.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loginMode === 'email' && !email.trim()) {
      setError('운영자 이메일 주소를 입력해 주세요.');
      return;
    }
    if (!password) {
      setError('비밀번호를 입력해 주세요.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/store-admin-auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'login',
          mode: loginMode,
          email: loginMode === 'email' ? email.trim() : undefined,
          password,
          rememberMe,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setError(data?.error || '로그인에 실패했습니다.');
        return;
      }
      setPassword('');
      await fetchAuthStatus();
    } catch {
      setError('서버 통신 중 오류가 발생했습니다.');
    } finally {
      setBusy(false);
    }
  };

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="flex flex-col items-center gap-3 text-slate-500">
          <div className="h-9 w-9 animate-spin rounded-full border-4 border-slate-200 border-t-slate-900" />
          <p className="text-xs font-bold">스토어 관리자 권한 확인 중...</p>
        </div>
      </div>
    );
  }

  if (status.authenticated) {
    return <>{children}</>;
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-slate-100 via-white to-slate-100 px-4 py-10">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-900 text-amber-300 shadow-lg">
            <ShieldCheck className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-black tracking-tight text-slate-900">
            {status.needsInitialSetup ? '스토어 관리자 최초 비밀번호 설정' : title}
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
            {status.needsInitialSetup
              ? '최초 1회만 관리자실 전용 비밀번호를 설정하면 이후 최종 소비자의 접근이 완전히 차단됩니다.'
              : subtitle}
          </p>
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xl sm:p-7">
          {error && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700">
              {error}
            </div>
          )}

          {status.needsInitialSetup ? (
            <form onSubmit={handleInitialSetup} className="space-y-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-[11px] font-medium text-emerald-900">
                <p className="flex items-center gap-1.5 font-extrabold">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                  로컬 보안 초기화 안내
                </p>
                <p className="mt-1 text-emerald-800">
                  설정하신 비밀번호는 암호화되어 <code>.env.local</code>(<code>STORE_ADMIN_PASSWORD</code>)에 저장됩니다.
                </p>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-extrabold text-slate-700">
                  새 관리자 비밀번호
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type={showPw ? 'text' : 'password'}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="영문·숫자·특수문자 포함 8자 이상"
                    className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-10 text-sm focus:border-slate-900 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((p) => !p)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700"
                    tabIndex={-1}
                  >
                    {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <PasswordRulesIndicator password={newPassword} />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-extrabold text-slate-700">
                  비밀번호 재확인
                </label>
                <input
                  type={showPw ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="한 번 더 입력해 주세요"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                />
                <PasswordMatchIndicator password={newPassword} passwordConfirm={confirmPassword} />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-slate-900 py-3 text-sm font-extrabold text-white shadow-md transition hover:bg-slate-800 disabled:opacity-50"
              >
                {busy ? '설정 저장 중...' : '관리자 비밀번호 설정하고 입장하기'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              {status.supabaseConnected && (
                <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setLoginMode('password');
                      setError('');
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-extrabold transition ${
                      loginMode === 'password'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    관리자 비밀번호
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLoginMode('email');
                      setError('');
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-extrabold transition ${
                      loginMode === 'email'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Mail className="h-3.5 w-3.5" />
                    운영자 계정(이메일)
                  </button>
                </div>
              )}

              {loginMode === 'email' && (
                <div>
                  <label className="mb-1.5 block text-xs font-extrabold text-slate-700">
                    운영자 이메일
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="owner@example.com"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-extrabold text-slate-700">
                  {loginMode === 'email'
                    ? '운영자 계정 비밀번호'
                    : status.hasPassword
                    ? '스토어 관리자 비밀번호'
                    : '비상 복구 인증키 (GDR_STORE_KEY)'}
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type={showPw ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      loginMode === 'email'
                        ? '계정 비밀번호 입력'
                        : status.hasPassword
                        ? '관리자 비밀번호를 입력하세요'
                        : 'gdr_live_... 스토어 인증키 입력'
                    }
                    className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-10 text-sm focus:border-slate-900 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((p) => !p)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700"
                    tabIndex={-1}
                  >
                    {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {status.hasStoreKeyFallback && loginMode === 'password' && (
                  <p className="mt-1.5 text-[11px] text-amber-700">
                    아직 <code>STORE_ADMIN_PASSWORD</code>가 미설정 상태입니다. 보유하신{' '}
                    <code>GDR_STORE_KEY</code>로 로그인한 뒤 [내 API 키 설정]에서 관리자 비밀번호를 지정하세요.
                  </p>
                )}
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 rounded accent-slate-900"
                />
                <span>이 브라우저에서 로그인 유지 (7일)</span>
              </label>

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-slate-900 py-3 text-sm font-extrabold text-white shadow-md transition hover:bg-slate-800 disabled:opacity-50"
              >
                {busy ? '인증 확인 중...' : '스토어 관리자실 입장'}
              </button>

              {status.isHubWorkspace && (
                <Link
                  href="/login?next=/admin01"
                  className="block w-full rounded-xl border border-indigo-200 bg-indigo-50/70 py-2.5 text-center text-xs font-extrabold text-indigo-700 transition hover:bg-indigo-100"
                >
                  플랫폼 통합 로그인(/login)으로 바로 입장 →
                </Link>
              )}
            </form>
          )}
        </div>

        {homeHref && (
          <div className="text-center">
            <Link
              href={homeHref}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 transition hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>내 쇼핑몰 홈으로 돌아가기</span>
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

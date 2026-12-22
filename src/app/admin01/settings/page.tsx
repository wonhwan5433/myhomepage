'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Database,
  MessageSquare,
  Mail,
  CreditCard,
  Copy,
  Check,
  Eye,
  EyeOff,
  Puzzle,
  KeyRound,
  ExternalLink,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Sparkles,
  ShieldCheck,
} from 'lucide-react';
import { EnvKeysConfig, EnvStatusSummary } from '@/types/store';
import { useAdminData } from '@/components/admin/AdminDataProvider';
import {
  PasswordMatchIndicator,
  PasswordRulesIndicator,
} from '@/components/PasswordRequirementsChecklist';
import { validatePassword } from '@/lib/password-policy';

type GuideSectionKey = 'supabase' | 'solapi' | 'resend' | 'toss';

const SUPABASE_AI_PROMPT =
  '이 내용들은 수파베이스 환경 변수들이다. 이 내용을 홈페이지 프로그램과 연결시켜 다오';

const SUPABASE_MCP_JSON = `{
  "mcpServers": {
    "supabase": {
      "command": "npx",
      "args": ["-y", "@supabase/mcp-server"],
      "env": {
        "SUPABASE_ACCESS_TOKEN": "발급받은_토큰_값"
      }
    }
  }
}`;

export default function AdminSettingsPage() {
  const { wallet, walletLoading, forcePreviewLock, refreshWallet } = useAdminData();
  const isCrmUnlocked = (wallet ? Boolean(wallet.isUnlocked) : true) && !forcePreviewLock;

  const [envKeys, setEnvKeys] = useState<EnvKeysConfig>({
    NEXT_PUBLIC_SUPABASE_URL: '',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: '',
    SUPABASE_SERVICE_ROLE_KEY: '',
    NEXT_PUBLIC_TOSS_CLIENT_KEY: '',
    TOSS_SECRET_KEY: '',
    SOLAPI_API_KEY: '',
    SOLAPI_API_SECRET: '',
    SOLAPI_SENDER_PHONE: '',
    RESEND_API_KEY: '',
    RESEND_FROM_EMAIL: '',
  });
  const [status, setStatus] = useState<EnvStatusSummary | null>(null);
  const [schemaSql, setSchemaSql] = useState('');
  const [internalStoreKey, setInternalStoreKey] = useState('');
  const [gdrKeyInput, setGdrKeyInput] = useState('');
  const [savingGdrKey, setSavingGdrKey] = useState(false);

  const [showSecrets, setShowSecrets] = useState(false);
  const [openGuides, setOpenGuides] = useState<Record<GuideSectionKey, boolean>>({
    supabase: false,
    solapi: false,
    resend: false,
    toss: false,
  });
  const [copiedSql, setCopiedSql] = useState(false);
  const [copiedVercel, setCopiedVercel] = useState(false);
  const [copiedAiPrompt, setCopiedAiPrompt] = useState(false);
  const [copiedMcpJson, setCopiedMcpJson] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [testingSb, setTestingSb] = useState(false);
  const [testingSolapi, setTestingSolapi] = useState(false);

  const [storeAdminEnvLine, setStoreAdminEnvLine] = useState('');
  const [hasExplicitStorePw, setHasExplicitStorePw] = useState(false);
  const [storeAuthMethod, setStoreAuthMethod] = useState<string | null>(null);
  const [currentAdminPw, setCurrentAdminPw] = useState('');
  const [newAdminPw, setNewAdminPw] = useState('');
  const [confirmAdminPw, setConfirmAdminPw] = useState('');
  const [savingAdminPw, setSavingAdminPw] = useState(false);
  const [adminPwNotice, setAdminPwNotice] = useState<{ ok: boolean; msg: string } | null>(null);

  const toggleGuide = (key: GuideSectionKey) => {
    setOpenGuides((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  useEffect(() => {
    fetch('/api/env')
      .then((r) => r.json())
      .then((d) => {
        if (d.keys) {
          setEnvKeys((prev) => ({
            ...prev,
            ...d.keys,
            RESEND_API_KEY: d.keys.RESEND_API_KEY ?? '',
            RESEND_FROM_EMAIL: d.keys.RESEND_FROM_EMAIL ?? '',
          }));
        }
        if (d.status) setStatus(d.status);
        if (d.schemaSql) setSchemaSql(d.schemaSql);
      })
      .catch(() => {});

    fetch('/api/store-admin-auth', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (d?.configuredEnvLine) {
          setStoreAdminEnvLine(String(d.configuredEnvLine));
          setHasExplicitStorePw(true);
        }
        if (d?.authMethod) {
          setStoreAuthMethod(String(d.authMethod));
        }
      })
      .catch(() => {});
  }, []);

  const handleChangeStoreAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validatePassword(newAdminPw)) {
      setAdminPwNotice({
        ok: false,
        msg: '새 관리자 비밀번호는 영문·숫자·특수문자를 포함하여 8자 이상이어야 합니다.',
      });
      return;
    }
    if (newAdminPw !== confirmAdminPw) {
      setAdminPwNotice({ ok: false, msg: '비밀번호 재확인 값이 일치하지 않습니다.' });
      return;
    }
    setSavingAdminPw(true);
    setAdminPwNotice(null);
    try {
      const res = await fetch('/api/store-admin-auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'change-password',
          currentPassword: currentAdminPw,
          newPassword: newAdminPw,
        }),
      });
      const data = await res.json();
      if (data?.configuredEnvLine) {
        setStoreAdminEnvLine(String(data.configuredEnvLine));
        setHasExplicitStorePw(true);
      }
      if (!res.ok || !data?.ok) {
        setAdminPwNotice({
          ok: false,
          msg: data?.error || '스토어 관리자 비밀번호 변경 중 오류가 발생했습니다.',
        });
        return;
      }
      setCurrentAdminPw('');
      setNewAdminPw('');
      setConfirmAdminPw('');
      setAdminPwNotice({
        ok: true,
        msg: data.message || '스토어 관리자 비밀번호가 변경되었습니다.',
      });
    } catch {
      setAdminPwNotice({ ok: false, msg: '비밀번호 변경 중 서버 통신 오류가 발생했습니다.' });
    } finally {
      setSavingAdminPw(false);
    }
  };

  const handleSaveGdrKey = async () => {
    const trimmed = gdrKeyInput.trim();
    if (!trimmed) {
      setNotice({ ok: false, msg: '중간계 수퍼관리자에게 전달받은 CRM 팩 인증키를 입력해 주세요.' });
      return;
    }
    setSavingGdrKey(true);
    setNotice(null);
    try {
      const res = await fetch('/api/gdr/wallet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ storeKey: trimmed }),
      });
      const data = await res.json();
      if (data?.ok) {
        setInternalStoreKey(data.storeKey || trimmed);
        setGdrKeyInput('');
        await refreshWallet();
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('gdr-wallet-refresh'));
        }
      }
      setNotice({
        ok: Boolean(data?.ok),
        msg: data?.message || 'CRM 팩 인증키 연결 중 오류가 발생했습니다.',
      });
    } catch {
      setNotice({ ok: false, msg: 'CRM 팩 인증키 연결 중 오류가 발생했습니다.' });
    } finally {
      setSavingGdrKey(false);
    }
  };

  const handleSaveAllEnv = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch('/api/env', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keys: envKeys }),
      });
      const data = await res.json();
      if (data.status) setStatus(data.status);
      if (data.keys) {
        setEnvKeys((prev) => ({
          ...prev,
          ...data.keys,
          RESEND_API_KEY: data.keys.RESEND_API_KEY ?? '',
          RESEND_FROM_EMAIL: data.keys.RESEND_FROM_EMAIL ?? '',
        }));
      }
      setNotice({ ok: Boolean(data.ok), msg: data.message });
    } catch {
      setNotice({ ok: false, msg: 'API 키 저장 중 오류가 발생했습니다.' });
    } finally {
      setBusy(false);
    }
  };

  const handleTestSupabase = async () => {
    setTestingSb(true);
    setNotice(null);
    try {
      const res = await fetch('/api/env', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'test-supabase',
          url: envKeys.NEXT_PUBLIC_SUPABASE_URL,
          serviceKey: envKeys.SUPABASE_SERVICE_ROLE_KEY,
        }),
      });
      const data = await res.json();
      setNotice({ ok: Boolean(data.ok), msg: data.message });
    } catch {
      setNotice({ ok: false, msg: '수파베이스 연결 확인 중 오류가 발생했습니다.' });
    } finally {
      setTestingSb(false);
    }
  };

  const handleTestSolapi = async () => {
    setTestingSolapi(true);
    setNotice(null);
    try {
      const res = await fetch('/api/env', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'test-solapi',
          apiKey: envKeys.SOLAPI_API_KEY,
          apiSecret: envKeys.SOLAPI_API_SECRET,
          senderPhone: envKeys.SOLAPI_SENDER_PHONE,
        }),
      });
      const data = await res.json();
      setNotice({ ok: Boolean(data.ok), msg: data.message });
    } catch {
      setNotice({ ok: false, msg: '솔라피 테스트 발송 중 오류가 발생했습니다.' });
    } finally {
      setTestingSolapi(false);
    }
  };

  const effectiveStoreKey = internalStoreKey || wallet?.storeKey || '';

  const vercelEnvText = [
    effectiveStoreKey ? `GDR_STORE_KEY=${effectiveStoreKey}` : '',
    storeAdminEnvLine || '',
    `NEXT_PUBLIC_SUPABASE_URL=${envKeys.NEXT_PUBLIC_SUPABASE_URL}`,
    `NEXT_PUBLIC_SUPABASE_ANON_KEY=${envKeys.NEXT_PUBLIC_SUPABASE_ANON_KEY}`,
    `SUPABASE_SERVICE_ROLE_KEY=${envKeys.SUPABASE_SERVICE_ROLE_KEY}`,
    `SOLAPI_API_KEY=${envKeys.SOLAPI_API_KEY}`,
    `SOLAPI_API_SECRET=${envKeys.SOLAPI_API_SECRET}`,
    `SOLAPI_SENDER_PHONE=${envKeys.SOLAPI_SENDER_PHONE}`,
    envKeys.RESEND_API_KEY ? `RESEND_API_KEY=${envKeys.RESEND_API_KEY}` : '',
    envKeys.RESEND_FROM_EMAIL ? `RESEND_FROM_EMAIL=${envKeys.RESEND_FROM_EMAIL}` : '',
    `NEXT_PUBLIC_TOSS_CLIENT_KEY=${envKeys.NEXT_PUBLIC_TOSS_CLIENT_KEY}`,
    `TOSS_SECRET_KEY=${envKeys.TOSS_SECRET_KEY}`,
  ]
    .filter(Boolean)
    .join('\n');

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-16">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
            SELF-OWNED STORE ENGINE
          </span>
          <h1 className="mt-0.5 text-2xl font-extrabold text-slate-900">
            내 쇼핑몰 API 키 직접 연결 설정
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            내 수파베이스(고객 DB) · 솔라피(문자) · 리센드(이메일) · 토스페이먼츠(결제) API 키를 내 폴더(.env.local)에 직접 연결해 100% 내 소유로 운영합니다.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowSecrets((p) => !p)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          {showSecrets ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          {showSecrets ? '입력 키 가리기' : '입력 키 눈으로 보기'}
        </button>
      </div>

      {notice && (
        <div
          className={`rounded-2xl p-4 text-xs font-bold leading-relaxed ${
            notice.ok
              ? 'border border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {notice.msg}
        </div>
      )}

      {/* 0. 가두리 CRM 팩 플러그인 인증키 (미연결 · 비상시에만 표시 — 연결되면 자동 숨김) */}
      {!walletLoading && !isCrmUnlocked && (
        <div className="space-y-3 rounded-3xl border border-indigo-200/80 bg-indigo-50/40 p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Puzzle className="h-5 w-5 text-indigo-600" />
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  🧩 가두리 CRM 팩 플러그인 인증키 (비상시 직접 입력)
                </h2>
                <p className="text-xs text-slate-500">
                  보통은 자동으로 연결됩니다. 혹시 접속이 안 될 때 중간계 수퍼관리자에게 전달받은 키를 입력해 주세요.
                </p>
              </div>
            </div>
            <span className="rounded-full bg-rose-100 px-3 py-1 text-xs font-bold text-rose-700">
              🔒 미승인 또는 미연결
            </span>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type={showSecrets ? 'text' : 'password'}
              autoComplete="off"
              placeholder="예: gdr_live_..."
              value={gdrKeyInput}
              onChange={(e) => setGdrKeyInput(e.target.value)}
              className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 font-mono text-xs text-slate-900"
            />
            <button
              type="button"
              disabled={savingGdrKey}
              onClick={handleSaveGdrKey}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-extrabold text-white transition hover:bg-indigo-500 disabled:opacity-50"
            >
              <KeyRound className="h-3.5 w-3.5" />
              {savingGdrKey ? '연결 확인 중...' : '인증키 저장 · 연결'}
            </button>
          </div>
        </div>
      )}

      {/* 1. 내 수파베이스 (고객 · 주문 DB) 직접 연결 */}
      <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Database className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                1. 내 수파베이스 (Supabase · 고객/주문 DB)
              </h2>
              <p className="text-xs text-slate-500">
                내 계정으로 만든 무료 수파베이스(온라인 고객 장부 금고) 키 3개를 넣으면 단골 인원 제한 없이 내 금고에 영구 저장됩니다.
              </p>
            </div>
          </div>

          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${
              status?.supabaseConnected
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            {status?.supabaseConnected ? '🟢 연결됨' : '미입력 (체험 DB 작동중)'}
          </span>
        </div>

        {/* 바로가기 & 초보자용 연결방법 버튼 바 */}
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-emerald-100 bg-emerald-50/50 px-3.5 py-2.5">
          <a
            href="https://supabase.com/dashboard"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-emerald-500"
          >
            <span>수파베이스 바로가기</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>

          <button
            type="button"
            onClick={() => toggleGuide('supabase')}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-extrabold transition ${
              openGuides.supabase
                ? 'border-emerald-600 bg-white text-emerald-800 shadow-xs'
                : 'border-emerald-200 bg-white text-slate-700 hover:border-emerald-400 hover:text-emerald-800'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5 text-emerald-600" />
            <span>{openGuides.supabase ? '연결방법 접기' : '초보자용 연결방법 보기 (5단계 절차)'}</span>
            {openGuides.supabase ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>

          <span className="text-[11px] font-medium text-slate-500">
            수파베이스가 처음이신가요? [연결방법 보기]를 누르면 화면 순서대로 쉽게 따라 하실 수 있습니다.
          </span>
        </div>

        {/* 수파베이스 단계별 상세 연결 가이드 */}
        {openGuides.supabase && (
          <div className="space-y-4 rounded-2xl border border-emerald-200 bg-slate-50/80 p-5 text-xs leading-relaxed text-slate-700">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <p className="text-sm font-extrabold text-slate-900">
                📘 수파베이스(Supabase) 처음부터 연결하는 법 (그대로 따라 하기)
              </p>
              <a
                href="https://supabase.com/dashboard"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-bold text-emerald-700 underline hover:text-emerald-600"
              >
                supabase.com 열기 <ExternalLink className="h-3 w-3" />
              </a>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1.5">
                <p className="font-extrabold text-slate-900">
                  1. 수파베이스 회원가입 및 로그인
                </p>
                <p className="text-slate-600">
                  • 위 <strong>[수파베이스 바로가기]</strong> 버튼을 눌러 회원가입 및 로그인을 진행합니다 (<strong>GitHub 계정</strong>을 사용하면 가장 간편합니다).
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1.5">
                <p className="font-extrabold text-slate-900">
                  2. 새 프로젝트 생성
                </p>
                <ol className="list-decimal pl-4 space-y-0.5 text-slate-600">
                  <li><strong>Start your project</strong> 버튼 클릭</li>
                  <li><strong>New project</strong> 선택 후 프로젝트 이름, 데이터베이스 비밀번호 설정 <em>(별도 보관)</em></li>
                  <li>리전(Region)에서 <strong>Northeast Asia (Seoul)</strong> 선택 후 <strong>Create new project</strong> 클릭</li>
                </ol>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1.5">
                <p className="font-extrabold text-slate-900">
                  3. API 키 (anon 키 · service_role 키) 찾기 및 복사
                </p>
                <ol className="list-decimal pl-4 space-y-0.5 text-slate-600">
                  <li>생성된 프로젝트의 좌측 하단 <strong>Project Settings</strong> (톱니바퀴 아이콘 ⚙️) 클릭</li>
                  <li>2번째 컬럼에서 <strong>API Keys</strong> 메뉴로 이동</li>
                  <li>상단 탭 오른쪽의 <strong>Legacy anon, service_role API keys</strong> 클릭</li>
                  <li><strong>anon (public)</strong> 키와 <strong>service_role (secret)</strong> 키를 각각 복사하여 메모장에 저장</li>
                </ol>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1.5">
                <p className="font-extrabold text-slate-900">
                  4. 프로젝트 URL (Project URL) 복사
                </p>
                <ol className="list-decimal pl-4 space-y-0.5 text-slate-600">
                  <li>좌측 메뉴의 <strong>Data API</strong> 항목으로 이동</li>
                  <li><strong>API URL</strong> 항목에 있는 URL(<code>https://xxxx.supabase.co</code>)을 복사하여 메모</li>
                </ol>
              </div>
            </div>

            {/* 5단계: 내 쇼핑몰 / 안티그래비티 연결 */}
            <div className="rounded-xl border border-emerald-200 bg-white p-4 space-y-2.5">
              <p className="font-extrabold text-slate-900">
                5. 내 쇼핑몰 및 개발 환경(안티그래비티 등)과 연결하기
              </p>
              <div className="space-y-1.5 text-slate-600">
                <p>
                  <strong>• 방법 A (이 화면에서 바로 저장)</strong> : 복사해 둔 3가지 정보(<strong>Project URL</strong>, <strong>anon key</strong>, <strong>service_role key</strong>)를 바로 아래 입력칸 3개에 넣고 하단 <strong>[전체 API 키 저장하기]</strong> 클릭 → <strong>[📋 수파베이스 장부 테이블 SQL 복사]</strong> 클릭 후 수파베이스 좌측 <code>SQL Editor</code>에 붙여넣고 <code>Run</code>을 누르면 완료됩니다.
                </p>
                <p>
                  <strong>• 방법 B (안티그래비티 AI 채팅창에 맡기기)</strong> : 개발 도구(Antigravity IDE 등)의 채팅창에 복사해 둔 3가지 정보와 함께 아래 요청 문구를 입력하고 실행합니다 (오류 발생 시 수정 요청을 반복하면 AI가 연결을 완료해 줍니다).
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-100 px-3.5 py-2.5">
                <code className="text-[11px] font-bold text-slate-800">
                  &quot;{SUPABASE_AI_PROMPT}&quot;
                </code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(SUPABASE_AI_PROMPT);
                    setCopiedAiPrompt(true);
                    setTimeout(() => setCopiedAiPrompt(false), 2000);
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                >
                  {copiedAiPrompt ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-600" /> 프롬프트 복사됨
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" /> 요청 문구 복사
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* 보너스: 수파베이스 MCP 연결 */}
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 font-extrabold text-indigo-950">
                  <Sparkles className="h-4 w-4 text-indigo-600" />
                  💡 한 단계 더 편해지는 꿀팁: 수파베이스 MCP 연결 (AI 자동 관리)
                </p>
                <a
                  href="https://supabase.com/dashboard/account/tokens"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-[11px] font-extrabold text-white shadow-xs transition hover:bg-indigo-500"
                >
                  <span>Supabase Personal Access Tokens 바로가기</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>

              <ol className="list-decimal pl-4 space-y-1 text-slate-700">
                <li>
                  위 <strong>[Supabase Personal Access Tokens 바로가기]</strong> (<code>https://supabase.com/dashboard/account/tokens</code>)로 이동해 로그인합니다.
                </li>
                <li>
                  <strong>Generate new token</strong> 버튼을 클릭하고, 토큰 이름(예: <code>MCP-Server</code>)을 입력한 뒤 토큰을 생성합니다.
                </li>
                <li>
                  생성된 토큰은 다시 확인하기 어려우므로 <strong>즉시 복사하여 안전한 곳에 보관</strong>합니다.
                </li>
                <li>
                  복사한 토큰을 AI 채팅창에 넣고 <strong>&quot;이걸로 MCP 환경 설정하고 연결해 줘&quot;</strong>라고 요청하면 자동 설정됩니다 <em>(직접 json 파일을 수동 수정할 필요가 없어 간편합니다)</em>.
                </li>
              </ol>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-indigo-900">
                    참고: 자동 설정되는 MCP 환경 구성 예시
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(SUPABASE_MCP_JSON);
                      setCopiedMcpJson(true);
                      setTimeout(() => setCopiedMcpJson(false), 2000);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-bold text-indigo-700 hover:bg-indigo-50"
                  >
                    {copiedMcpJson ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-600" /> JSON 복사됨
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" /> MCP JSON 복사
                      </>
                    )}
                  </button>
                </div>
                <pre className="overflow-x-auto rounded-xl bg-slate-900 p-3 font-mono text-[11px] leading-relaxed text-emerald-300">
                  {SUPABASE_MCP_JSON}
                </pre>
              </div>

              <p className="rounded-lg bg-white/80 px-3 py-2 text-[11px] font-bold text-indigo-950">
                ✅ 여기까지 마치면 (<strong>anon key</strong> · <strong>service_role key</strong> · <strong>project url</strong>) + <strong>MCP token</strong>까지 모두 설정되어 대부분의 DB 연결·테이블 문제가 해결됩니다!
              </p>
            </div>

            {/* 6단계: 최종소비자(단골) 회원가입 및 비밀번호 찾기 Auth 자동 연동 안내 */}
            <div className="rounded-xl border border-emerald-200 bg-white p-4 space-y-2">
              <p className="font-extrabold text-slate-900">
                6. 내 쇼핑몰 최종소비자(단골 고객) 정식 비밀번호 체계 자동 개통
              </p>
              <ul className="list-disc pl-4 space-y-1 text-slate-600">
                <li>
                  위 <strong>[📋 수파베이스 장부 테이블 SQL 복사]</strong>를 내 수파베이스 <code>SQL Editor</code>에서 <code>Run</code>하시면, 내 쇼핑몰 단골의 회원가입·로그인(영문·숫자·특수문자 8자 이상)과 <code>Authentication → Users</code>가 자동 연동됩니다.
                </li>
                <li>
                  하단 <strong>3. 리센드(Resend)</strong> 키를 연결하시면 내 브랜드 명의 비밀번호 재설정 메일이 자동 발송되며, 리센드 미연결 시에도 수파베이스 기본 메일러(<code>Authentication → URL Configuration → Site URL</code>에 내 쇼핑몰 도메인 등록 권장) 또는{' '}
                  <strong>[고객 관리(CRM) → 단골 360° 차트]</strong>의 <strong>임시비번 자동생성 · 재설정 링크 복사</strong>로 즉시 응대할 수 있습니다.
                </li>
              </ul>
            </div>
          </div>
        )}

        <div className="space-y-2.5">
          <input
            type="text"
            autoComplete="off"
            placeholder="NEXT_PUBLIC_SUPABASE_URL (예: https://xxxx.supabase.co)"
            value={envKeys.NEXT_PUBLIC_SUPABASE_URL}
            onChange={(e) =>
              setEnvKeys({ ...envKeys, NEXT_PUBLIC_SUPABASE_URL: e.target.value })
            }
            className="w-full rounded-xl border border-slate-300 px-4 py-2.5 font-mono text-xs"
          />
          <input
            type={showSecrets ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="NEXT_PUBLIC_SUPABASE_ANON_KEY (anon public 키)"
            value={envKeys.NEXT_PUBLIC_SUPABASE_ANON_KEY}
            onChange={(e) =>
              setEnvKeys({ ...envKeys, NEXT_PUBLIC_SUPABASE_ANON_KEY: e.target.value })
            }
            className="w-full rounded-xl border border-slate-300 px-4 py-2.5 font-mono text-xs"
          />
          <input
            type={showSecrets ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="SUPABASE_SERVICE_ROLE_KEY (service_role secret 키)"
            value={envKeys.SUPABASE_SERVICE_ROLE_KEY}
            onChange={(e) =>
              setEnvKeys({ ...envKeys, SUPABASE_SERVICE_ROLE_KEY: e.target.value })
            }
            className="w-full rounded-xl border border-slate-300 px-4 py-2.5 font-mono text-xs"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={testingSb}
            onClick={handleTestSupabase}
            className="rounded-xl border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
          >
            {testingSb ? '확인 중...' : '수파베이스 연결 테스트'}
          </button>
          <button
            type="button"
            onClick={() => {
              if (schemaSql) {
                navigator.clipboard.writeText(schemaSql);
                setCopiedSql(true);
                setTimeout(() => setCopiedSql(false), 2000);
              }
            }}
            className="rounded-xl border border-emerald-600 bg-white px-4 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-50"
          >
            {copiedSql ? '✓ 장부 테이블 SQL 복사됨' : '📋 수파베이스 장부 테이블 SQL 복사'}
          </button>
        </div>
      </div>

      {/* 2. 내 솔라피 (문자 발송) 직접 연결 */}
      <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <MessageSquare className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                2. 내 솔라피 (Solapi · 단골 문자/알림톡 발송)
              </h2>
              <p className="text-xs text-slate-500">
                내 솔라피 계정 API 키와 발신번호를 입력하면 중간 수수료 없이 실비로 단골 문자가 발송됩니다.
              </p>
            </div>
          </div>

          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${
              status?.solapiConnected
                ? 'bg-blue-100 text-blue-800'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            {status?.solapiConnected ? '🟢 연결됨' : '미입력 (문자 시뮬레이션 모드)'}
          </span>
        </div>

        {/* 솔라피 바로가기 & 연결방법 버튼 바 */}
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-blue-100 bg-blue-50/50 px-3.5 py-2.5">
          <a
            href="https://solapi.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-blue-500"
          >
            <span>솔라피 바로가기</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>

          <a
            href="https://console.solapi.com/credentials"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3 py-2 text-xs font-bold text-blue-700 transition hover:bg-blue-50"
          >
            <span>API 키 발급 화면</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>

          <button
            type="button"
            onClick={() => toggleGuide('solapi')}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-extrabold transition ${
              openGuides.solapi
                ? 'border-blue-600 bg-white text-blue-800 shadow-xs'
                : 'border-blue-200 bg-white text-slate-700 hover:border-blue-400 hover:text-blue-800'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5 text-blue-600" />
            <span>{openGuides.solapi ? '연결방법 접기' : '연결방법 보기'}</span>
            {openGuides.solapi ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {openGuides.solapi && (
          <div className="space-y-2.5 rounded-2xl border border-blue-200 bg-slate-50/80 p-4 text-xs leading-relaxed text-slate-700">
            <p className="font-extrabold text-slate-900">
              📘 솔라피(Solapi) 문자 발송 연결 절차 (4단계)
            </p>
            <ol className="list-decimal pl-4 space-y-1">
              <li>
                위 <strong>[솔라피 바로가기]</strong> 버튼을 눌러 회원가입 및 로그인을 진행합니다 (가입 시 무료 체험 포인트가 지급됩니다).
              </li>
              <li>
                솔라피 콘솔의 <strong>발신번호 관리</strong> 메뉴에서 내 휴대폰 번호 또는 매장 대표번호를 본인인증으로 사전 등록합니다.
              </li>
              <li>
                위 <strong>[API 키 발급 화면]</strong> (좌측 <code>개발자 도구 → API Key 관리</code>)으로 이동해 <strong>새로운 API Key 생성</strong>을 클릭하고 <strong>API Key</strong>와 <strong>API Secret</strong> 두 가지를 복사합니다.
              </li>
              <li>
                바로 아래 3개 입력칸에 <code>API Key</code>, <code>API Secret</code>, <code>등록한 발신번호(숫자만)</code>를 넣고 하단 <strong>[전체 API 키 저장하기]</strong>를 누른 뒤, <strong>[📱 내 휴대폰으로 테스트 문자 보내기]</strong>로 확인하면 완료됩니다!
              </li>
            </ol>
          </div>
        )}

        <div className="grid gap-2.5 sm:grid-cols-3">
          <input
            type={showSecrets ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="SOLAPI_API_KEY"
            value={envKeys.SOLAPI_API_KEY}
            onChange={(e) => setEnvKeys({ ...envKeys, SOLAPI_API_KEY: e.target.value })}
            className="rounded-xl border border-slate-300 px-4 py-2.5 font-mono text-xs"
          />
          <input
            type={showSecrets ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="SOLAPI_API_SECRET"
            value={envKeys.SOLAPI_API_SECRET}
            onChange={(e) => setEnvKeys({ ...envKeys, SOLAPI_API_SECRET: e.target.value })}
            className="rounded-xl border border-slate-300 px-4 py-2.5 font-mono text-xs"
          />
          <input
            type="text"
            autoComplete="off"
            placeholder="발신번호 (01012345678)"
            value={envKeys.SOLAPI_SENDER_PHONE}
            onChange={(e) => setEnvKeys({ ...envKeys, SOLAPI_SENDER_PHONE: e.target.value })}
            className="rounded-xl border border-slate-300 px-4 py-2.5 font-mono text-xs"
          />
        </div>

        <div>
          <button
            type="button"
            disabled={testingSolapi}
            onClick={handleTestSolapi}
            className="rounded-xl border border-blue-300 bg-blue-50 px-4 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100"
          >
            {testingSolapi ? '발송 중...' : '📱 내 휴대폰으로 테스트 문자 보내기'}
          </button>
        </div>
      </div>

      {/* 3. 내 리센드 (이메일 발송) 직접 연결 */}
      <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Mail className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                3. 내 리센드 (Resend · 단골 이메일 무료 발송)
              </h2>
              <p className="text-xs text-slate-500">
                리센드 API 키를 연결하면 CRM 고객관리에서 단골에게 뉴스레터·할인쿠폰 이메일을 무료(월 3,000통)로 발송할 수 있습니다.
              </p>
            </div>
          </div>

          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${
              status?.resendConnected
                ? 'bg-amber-100 text-amber-900'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            {status?.resendConnected ? '🟢 연결됨' : '미입력 (이메일 시뮬레이션 모드)'}
          </span>
        </div>

        {/* 리센드 바로가기 & 연결방법 버튼 바 */}
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-amber-100 bg-amber-50/50 px-3.5 py-2.5">
          <a
            href="https://resend.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-amber-500"
          >
            <span>리센드 바로가기</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>

          <a
            href="https://resend.com/api-keys"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs font-bold text-amber-800 transition hover:bg-amber-50"
          >
            <span>API Keys 바로가기</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>

          <button
            type="button"
            onClick={() => toggleGuide('resend')}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-extrabold transition ${
              openGuides.resend
                ? 'border-amber-600 bg-white text-amber-900 shadow-xs'
                : 'border-amber-200 bg-white text-slate-700 hover:border-amber-400 hover:text-amber-900'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5 text-amber-600" />
            <span>{openGuides.resend ? '연결방법 접기' : '연결방법 보기'}</span>
            {openGuides.resend ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {openGuides.resend && (
          <div className="space-y-2.5 rounded-2xl border border-amber-200 bg-slate-50/80 p-4 text-xs leading-relaxed text-slate-700">
            <p className="font-extrabold text-slate-900">
              📘 리센드(Resend) 이메일 발송 연결 절차 (4단계)
            </p>
            <ol className="list-decimal pl-4 space-y-1">
              <li>
                위 <strong>[리센드 바로가기]</strong> 버튼을 눌러 회원가입 및 로그인합니다 (<strong>GitHub 계정</strong>으로 간편 가입 가능).
              </li>
              <li>
                좌측 <strong>API Keys</strong> 메뉴(또는 위 <strong>[API Keys 바로가기]</strong>)로 이동해 <strong>Create API Key</strong> 버튼을 클릭합니다.
              </li>
              <li>
                이름(예: <code>MyStore-CRM</code>)을 입력하고 발급된 <code>re_...</code>로 시작하는 키를 즉시 복사해 아래 첫 번째 칸(<code>RESEND_API_KEY</code>)에 붙여넣습니다.
              </li>
              <li>
                <strong>발신 이메일 주소</strong>는 테스트 단계에서는 비워두셔도 기본 주소(<code>onboarding@resend.dev</code>)로 작동하며, 내 도메인이 있다면 리센드 좌측 <code>Domains</code> 메뉴에 도메인 등록 후 <code>hello@내도메인.com</code> 형태로 입력한 뒤 하단 <strong>[전체 API 키 저장하기]</strong>를 눌러주세요.
              </li>
            </ol>
          </div>
        )}

        <div className="grid gap-2.5 sm:grid-cols-2">
          <input
            type={showSecrets ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="RESEND_API_KEY (예: re_xxxxxxxx...)"
            value={envKeys.RESEND_API_KEY || ''}
            onChange={(e) => setEnvKeys({ ...envKeys, RESEND_API_KEY: e.target.value })}
            className="rounded-xl border border-slate-300 px-4 py-2.5 font-mono text-xs"
          />
          <input
            type="text"
            autoComplete="off"
            placeholder="발신 이메일 (선택 · 미입력 시 onboarding@resend.dev)"
            value={envKeys.RESEND_FROM_EMAIL || ''}
            onChange={(e) => setEnvKeys({ ...envKeys, RESEND_FROM_EMAIL: e.target.value })}
            className="rounded-xl border border-slate-300 px-4 py-2.5 font-mono text-xs"
          />
        </div>
      </div>

      {/* 4. 내 토스페이먼츠 (카드 결제) 직접 연결 */}
      <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <CreditCard className="mt-0.5 h-5 w-5 shrink-0 text-violet-600" />
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                4. 내 토스페이먼츠 (카드 · 간편결제 · 추후 입력 가능)
              </h2>
              <p className="text-xs text-slate-500">
                사업자 심사 완료 후 입력하셔도 되며, 입력 전에도 쇼핑몰 모의 결제는 100% 작동합니다.
              </p>
            </div>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${
              status?.tossConnected
                ? 'bg-violet-100 text-violet-800'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            {status?.tossConnected ? `🟢 연결됨 (${status.tossMode})` : '미입력 (모의결제 작동중)'}
          </span>
        </div>

        {/* 토스페이먼츠 바로가기 & 연결방법 버튼 바 */}
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-violet-100 bg-violet-50/50 px-3.5 py-2.5">
          <a
            href="https://developers.tosspayments.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-violet-500"
          >
            <span>토스페이먼츠 개발자센터 바로가기</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>

          <button
            type="button"
            onClick={() => toggleGuide('toss')}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-extrabold transition ${
              openGuides.toss
                ? 'border-violet-600 bg-white text-violet-900 shadow-xs'
                : 'border-violet-200 bg-white text-slate-700 hover:border-violet-400 hover:text-violet-900'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5 text-violet-600" />
            <span>{openGuides.toss ? '연결방법 접기' : '연결방법 보기'}</span>
            {openGuides.toss ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {openGuides.toss && (
          <div className="space-y-2.5 rounded-2xl border border-violet-200 bg-slate-50/80 p-4 text-xs leading-relaxed text-slate-700">
            <p className="font-extrabold text-slate-900">
              📘 토스페이먼츠 결제 연동 절차 (3단계)
            </p>
            <ol className="list-decimal pl-4 space-y-1">
              <li>
                위 <strong>[토스페이먼츠 개발자센터 바로가기]</strong>로 이동해 회원가입 및 로그인합니다.
              </li>
              <li>
                상단 <strong>내 개발정보 → API 키</strong> 메뉴에서 <strong>클라이언트 키</strong>(<code>test_ck_...</code> 또는 <code>live_ck_...</code>)와 <strong>시크릿 키</strong>(<code>test_sk_...</code> 또는 <code>live_sk_...</code>)를 복사합니다.
              </li>
              <li>
                아래 두 칸에 각각 붙여넣고 하단 <strong>[전체 API 키 저장하기]</strong>를 누르면 적용됩니다 <em>(카드사 심사 전에는 테스트 키로 먼저 테스트하실 수 있습니다)</em>.
              </li>
            </ol>
          </div>
        )}

        <div className="grid gap-2.5 sm:grid-cols-2">
          <input
            type="text"
            autoComplete="off"
            placeholder="NEXT_PUBLIC_TOSS_CLIENT_KEY"
            value={envKeys.NEXT_PUBLIC_TOSS_CLIENT_KEY}
            onChange={(e) =>
              setEnvKeys({ ...envKeys, NEXT_PUBLIC_TOSS_CLIENT_KEY: e.target.value })
            }
            className="rounded-xl border border-slate-300 px-4 py-2.5 font-mono text-xs"
          />
          <input
            type={showSecrets ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="TOSS_SECRET_KEY"
            value={envKeys.TOSS_SECRET_KEY}
            onChange={(e) => setEnvKeys({ ...envKeys, TOSS_SECRET_KEY: e.target.value })}
            className="rounded-xl border border-slate-300 px-4 py-2.5 font-mono text-xs"
          />
        </div>
      </div>

      {/* 5. 스토어 관리자실(/admin01) 비밀번호 변경 */}
      <form
        onSubmit={handleChangeStoreAdminPassword}
        className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-slate-900" />
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                5. 스토어 관리자실(/admin01) 비밀번호 관리
              </h2>
              <p className="text-xs text-slate-500">
                최종 소비자가 관리자 화면에 들어오지 못하도록 보호하는 스토어 운영자(사용자) 전용 비밀번호입니다.
              </p>
            </div>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${
              hasExplicitStorePw
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-amber-100 text-amber-800'
            }`}
          >
            {hasExplicitStorePw ? '🔒 관리자 비밀번호 설정됨' : '미설정 (초기 설정 권장)'}
          </span>
        </div>

        {adminPwNotice && (
          <div
            className={`rounded-xl p-3 text-xs font-bold ${
              adminPwNotice.ok
                ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            {adminPwNotice.msg}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          {hasExplicitStorePw && storeAuthMethod === 'password' && (
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-bold text-slate-700">
                현재 관리자 비밀번호
              </label>
              <input
                type={showSecrets ? 'text' : 'password'}
                required
                value={currentAdminPw}
                onChange={(e) => setCurrentAdminPw(e.target.value)}
                placeholder="현재 사용 중인 관리자 비밀번호 입력"
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-xs"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              새 관리자 비밀번호
            </label>
            <input
              type={showSecrets ? 'text' : 'password'}
              required
              value={newAdminPw}
              onChange={(e) => setNewAdminPw(e.target.value)}
              placeholder="영문·숫자·특수문자 포함 8자 이상"
              className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              새 비밀번호 확인
            </label>
            <input
              type={showSecrets ? 'text' : 'password'}
              required
              value={confirmAdminPw}
              onChange={(e) => setConfirmAdminPw(e.target.value)}
              placeholder="새 비밀번호 한 번 더 입력"
              className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-xs"
            />
          </div>
        </div>

        <PasswordRulesIndicator password={newAdminPw} />
        <PasswordMatchIndicator password={newAdminPw} passwordConfirm={confirmAdminPw} />

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <p className="text-[11px] text-slate-400">
            저장 시 <code>.env.local</code>(<code>STORE_ADMIN_PASSWORD</code>)에 단방향 암호화되어 기록되며, Vercel 배포용 복사에도 자동 포함됩니다.
          </p>
          <button
            type="submit"
            disabled={savingAdminPw}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-extrabold text-white transition hover:bg-slate-800 disabled:opacity-50"
          >
            <KeyRound className="h-3.5 w-3.5" />
            {savingAdminPw ? '저장 중...' : '관리자 비밀번호 변경 저장'}
          </button>
        </div>
      </form>

      {/* 하단 저장 및 Vercel 복사 버튼 */}
      <div className="flex flex-col sm:flex-row gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={handleSaveAllEnv}
          className="flex-1 rounded-2xl bg-slate-900 py-4 text-sm font-extrabold text-white shadow-md hover:bg-slate-800 disabled:opacity-50"
        >
          {busy ? '저장 중...' : '💾 내 폴더(.env.local)에 전체 API 키 저장하기'}
        </button>

        <button
          type="button"
          onClick={() => {
            navigator.clipboard.writeText(vercelEnvText);
            setCopiedVercel(true);
            setTimeout(() => setCopiedVercel(false), 2000);
          }}
          className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-slate-300 bg-white px-5 py-4 text-xs font-extrabold text-slate-700 hover:bg-slate-50"
        >
          {copiedVercel ? (
            <>
              <Check className="h-4 w-4 text-emerald-600" /> Vercel 환경변수 복사됨
            </>
          ) : (
            <>
              <Copy className="h-4 w-4" /> Vercel 배포용 전체 복사
            </>
          )}
        </button>

        <Link
          href="/"
          className="inline-flex items-center justify-center rounded-2xl border border-emerald-300 bg-emerald-50 px-5 py-4 text-xs font-extrabold text-emerald-800 hover:bg-emerald-100"
        >
          내 쇼핑몰 보기 →
        </Link>
      </div>
    </div>
  );
}

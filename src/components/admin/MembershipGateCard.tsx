'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Lock,
  Calendar,
  CheckCircle2,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Megaphone,
  Newspaper,
  ChevronDown,
  PhoneCall,
  Puzzle,
  KeyRound,
} from 'lucide-react';
import { GdrWalletSummary } from '@/types/store';
import { formatCrmPackBadgeLabel, notifyGdrWalletUpdated } from '@/lib/crm-pack-sync';

interface MembershipGateCardProps {
  wallet: GdrWalletSummary | null;
  isPreviewSimulatingLock?: boolean;
  onUnlocked?: () => void;
}

export function MembershipGateCard({
  wallet,
  isPreviewSimulatingLock = false,
  onUnlocked,
}: MembershipGateCardProps) {
  const [checking, setChecking] = useState(false);
  const [manualKey, setManualKey] = useState('');
  const [keySubmitting, setKeySubmitting] = useState(false);
  const [keyFeedback, setKeyFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [showLookup, setShowLookup] = useState(false);
  const [ownerName, setOwnerName] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [lookupSubmitting, setLookupSubmitting] = useState(false);
  const [lookupFeedback, setLookupFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const state = isPreviewSimulatingLock ? 'suspended' : wallet?.membershipState || 'expired';
  const st = wallet?.store;
  const packVer = formatCrmPackBadgeLabel(st?.cohort);

  const getTitle = () => {
    if (state === 'suspended') {
      return '고객관리(CRM 팩) 탭이 비활성화(잠금)되었습니다';
    }
    if (state === 'upcoming') {
      return '고객관리(CRM 팩) 이용 시작일 대기 중입니다';
    }
    return '이용 기간이 종료되어 고객관리(CRM 팩) 탭이 잠겼습니다';
  };

  const handleRefreshStatus = async () => {
    setChecking(true);
    try {
      const res = await fetch('/api/gdr/wallet');
      const data = await res.json();
      notifyGdrWalletUpdated();
      if (data?.isUnlocked && !isPreviewSimulatingLock) {
        onUnlocked?.();
      }
    } catch {
      // ignore network glitches
    } finally {
      setChecking(false);
    }
  };

  const handleManualKeyConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = manualKey.trim();
    if (!trimmed) {
      setKeyFeedback({
        ok: false,
        text: '중간계 수퍼관리자에게 전달받은 인증키를 입력해 주세요.',
      });
      return;
    }
    setKeySubmitting(true);
    setKeyFeedback(null);
    try {
      const res = await fetch('/api/gdr/wallet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ storeKey: trimmed }),
      });
      const data = await res.json();
      if (data?.ok) {
        setKeyFeedback({
          ok: Boolean(data?.isUnlocked),
          text: data.message || '인증키가 연결되었습니다.',
        });
        notifyGdrWalletUpdated();
        if (data?.isUnlocked && !isPreviewSimulatingLock) {
          onUnlocked?.();
        }
      } else {
        setKeyFeedback({
          ok: false,
          text: data?.message || data?.error || '유효하지 않은 CRM 팩 인증키입니다.',
        });
      }
    } catch {
      setKeyFeedback({
        ok: false,
        text: '인증키 확인 중 일시적인 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.',
      });
    } finally {
      setKeySubmitting(false);
    }
  };

  const handleLookupConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ownerName.trim() || !ownerPhone.trim()) {
      setLookupFeedback({ ok: false, text: '성함과 연락처를 모두 입력해 주세요.' });
      return;
    }
    setLookupSubmitting(true);
    setLookupFeedback(null);
    try {
      const res = await fetch('/api/gdr/wallet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ownerName: ownerName.trim(), ownerPhone: ownerPhone.trim() }),
      });
      const data = await res.json();
      if (data?.ok) {
        setLookupFeedback({
          ok: true,
          text: data.message || '매장 정보가 확인되었습니다.',
        });
        notifyGdrWalletUpdated();
        if (data?.isUnlocked && !isPreviewSimulatingLock) {
          onUnlocked?.();
        }
      } else {
        setLookupFeedback({
          ok: false,
          text:
            data?.message ||
            data?.error ||
            '등록된 매장 정보를 찾지 못했습니다. 스튜디오(/studio) 또는 수퍼관리자에게 전달받은 스토어 인증키(gdr_live_...)를 위 칸에 입력해 주세요.',
        });
      }
    } catch {
      setLookupFeedback({
        ok: false,
        text: '연결 확인 중 일시적인 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.',
      });
    } finally {
      setLookupSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 py-4">
      <div className="space-y-6 rounded-3xl border border-slate-200 bg-white p-7 shadow-sm sm:p-9">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-rose-100 text-rose-600">
            <Lock className="h-7 w-7" />
          </div>
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1 text-[11px] font-bold text-amber-300">
              <Puzzle className="h-3.5 w-3.5" />
              가두리 CRM 팩 플러그인 ({packVer}) 잠금 안내
            </span>
            <h1 className="mt-2 text-xl font-extrabold text-slate-900 sm:text-2xl">
              {getTitle()}
            </h1>
            {(st?.start_date || st?.end_date || isPreviewSimulatingLock) && (
              <p className="mt-1 flex items-center gap-1.5 text-xs font-bold text-rose-600">
                <Calendar className="h-3.5 w-3.5" />
                {isPreviewSimulatingLock
                  ? '이용 기간 예시: 수퍼관리자 차단/종료 시 화면 미리보기'
                  : `등록된 이용 기간: ${st?.start_date || '-'} ~ ${st?.end_date || '-'}`}
              </p>
            )}
          </div>
        </div>

        {/* 핵심 안내 콜아웃: 고객관리 탭을 활성화하려면 중간계에 연락하세요. */}
        <div className="rounded-2xl border-2 border-indigo-200 bg-indigo-50/80 p-5 text-slate-900">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="space-y-1.5">
              <p className="flex items-center gap-2 text-base font-black text-indigo-950">
                <PhoneCall className="h-5 w-5 shrink-0 text-indigo-600" />
                고객관리 탭을 활성화하려면 중간계에 연락하세요.
              </p>
              <p className="text-xs leading-relaxed text-indigo-900/80">
                중간계 수퍼관리자가 권한을 승인하면 별도의 코드 입력이나 프로그램 재설치 없이 즉시 잠금이 해제됩니다.
              </p>
            </div>
            <button
              type="button"
              onClick={handleRefreshStatus}
              disabled={checking}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
              {checking ? '승인 상태 확인 중...' : '승인 상태 다시 확인하기 (즉시 연결)'}
            </button>
          </div>
        </div>

        {/* 2컬럼 대비 안내: 평생 정상 운영 vs CRM 팩 플러그인 */}
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-5 text-xs leading-relaxed text-emerald-950">
            <p className="flex items-center gap-1.5 text-sm font-extrabold text-emerald-900">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              평생 정상 운영되는 내 쇼핑몰 기본 기능
            </p>
            <p className="text-emerald-900/90">
              중간계 CRM 팩 권한과 무관하게 <strong>내 자사몰과 핵심 운영실은 영구 소유</strong>로 정상 작동합니다.
            </p>
            <ul className="space-y-1.5 text-[11px] font-semibold text-emerald-900">
              <li>• 내 쇼핑몰 홈페이지 및 상품 진열·장바구니</li>
              <li>• 주문 · 결제 관리 (/admin01/orders)</li>
              <li>• 팝업 · 커뮤니티 댓글 관리 · 통계 리포트</li>
              <li>• 내 API 키 설정 (Supabase · 토스 · 솔라피)</li>
            </ul>
          </div>

          <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-5 text-xs leading-relaxed text-slate-800">
            <p className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
              <Puzzle className="h-4 w-4 shrink-0 text-indigo-600" />
              중간계 승인 시 열리는 CRM 팩 플러그인
            </p>
            <p className="text-slate-600">
              플러그인이 활성화되면 고객 재구매를 만드는 3가지 기능이 즉시 열립니다.
            </p>
            <div className="space-y-2 text-[11px]">
              <div className="flex items-start gap-2">
                <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span>
                  <strong className="text-slate-900">1. 고객관리 CRM & 세그먼트 문자</strong> — VIP·이탈위기 자동 분류 및 단체 문자 발송
                </span>
              </div>
              <div className="flex items-start gap-2">
                <Megaphone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600" />
                <span>
                  <strong className="text-slate-900">2. 매월 추천 이벤트 리스트</strong> — 시즌별 이벤트 일정 및 원클릭 문자 문구 제공
                </span>
              </div>
              <div className="flex items-start gap-2">
                <Newspaper className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                <span>
                  <strong className="text-slate-900">3. 지속 마케팅 뉴스 브리핑</strong> — 버전 고도화에 맞춰 실전 마케팅 노하우 자동 제공
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 보조 수단: 중간계 인증키 직접 입력 (기본 오픈) + 이름·연락처 자동 찾기 아코디언 */}
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
              <KeyRound className="h-4 w-4 text-indigo-600" />
              🔎 자동 연결이 안 되시나요? (중간계 인증키 입력 또는 이름·연락처 확인)
            </p>
            <span className="text-[11px] font-medium text-slate-500">
              접속이 안 될 때 수퍼관리자에게 전달받은 키를 붙여넣으세요
            </span>
          </div>

          <form onSubmit={handleManualKeyConnect} className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={manualKey}
              onChange={(e) => setManualKey(e.target.value)}
              placeholder="중간계 CRM 팩 인증키 붙여넣기 (예: gdr_live_...)"
              className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              disabled={keySubmitting}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-indigo-500 disabled:opacity-50"
            >
              <KeyRound className="h-3.5 w-3.5" />
              {keySubmitting ? '인증키 확인 중...' : '인증키로 즉시 연결'}
            </button>
          </form>

          {keyFeedback && (
            <p
              className={`text-xs font-bold ${
                keyFeedback.ok ? 'text-emerald-700' : 'text-rose-600'
              }`}
            >
              {keyFeedback.text}
            </p>
          )}

          <div className="border-t border-slate-200/80 pt-2">
            <button
              type="button"
              onClick={() => setShowLookup((prev) => !prev)}
              className="flex w-full items-center justify-between py-1 text-left text-xs font-bold text-slate-600 hover:text-slate-900"
            >
              <span>이름 · 연락처로 자동 찾기 (인증키를 모르실 때)</span>
              <ChevronDown
                className={`h-4 w-4 text-slate-400 transition-transform ${showLookup ? 'rotate-180' : ''}`}
              />
            </button>
            {showLookup && (
              <form onSubmit={handleLookupConnect} className="mt-2 space-y-2.5">
                <p className="text-[11px] text-slate-500">
                  로그인된 사용자 계정 또는 로컬 스튜디오 환경에서 성함·연락처로 매장을 확인합니다. 클라우드 독립 운영 환경에서는 보안상 위 칸에 <strong>스토어 인증키(gdr_live_...)</strong>를 직접 붙여넣어 주세요.
                </p>
                <div className="grid gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="사용자 성함 (예: 김민수)"
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500"
                  />
                  <input
                    type="text"
                    value={ownerPhone}
                    onChange={(e) => setOwnerPhone(e.target.value)}
                    placeholder="연락처 (예: 010-1234-5678)"
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500"
                  />
                  <button
                    type="submit"
                    disabled={lookupSubmitting}
                    className="rounded-xl bg-slate-800 px-4 py-2 text-xs font-extrabold text-white transition hover:bg-slate-700 disabled:opacity-50"
                  >
                    {lookupSubmitting ? '연결 확인 중...' : '이름·연락처로 연결'}
                  </button>
                </div>
                {lookupFeedback && (
                  <p
                    className={`text-xs font-bold ${
                      lookupFeedback.ok ? 'text-emerald-700' : 'text-rose-600'
                    }`}
                  >
                    {lookupFeedback.text}
                  </p>
                )}
              </form>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
          <Link
            href="/admin01/orders"
            className="inline-flex items-center gap-1.5 font-bold text-slate-600 hover:text-slate-900"
          >
            <ShoppingBag className="h-4 w-4" />
            내 쇼핑몰 주문 · 배송 관리로 이동 →
          </Link>
          {isPreviewSimulatingLock && (
            <button
              type="button"
              onClick={() => {
                sessionStorage.removeItem('gdr_preview_force_lock');
                window.dispatchEvent(new Event('gdr-preview-lock-change'));
              }}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-500"
            >
              🟢 다시 승인된 화면으로 돌아가기
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Lock,
  CalendarHeart,
  Users,
  CheckCircle2,
  ArrowRight,
  Puzzle,
} from 'lucide-react';
import { useAdminData } from '@/components/admin/AdminDataProvider';
import { formatCrmPackBadgeLabel } from '@/lib/crm-pack-sync';

export function GdrWalletBanner() {
  const pathname = usePathname();
  const { wallet, walletLoading, forcePreviewLock } = useAdminData();

  if (pathname !== '/admin01') {
    return null;
  }

  if (walletLoading) {
    return (
      <div className="mb-5 h-12 rounded-2xl border border-slate-200 bg-white/70 animate-pulse" />
    );
  }

  if (!wallet) return null;

  const isUnlocked = Boolean(wallet.isUnlocked) && !forcePreviewLock;
  const st = wallet.store;
  const packVer = formatCrmPackBadgeLabel(st?.cohort);

  if (!isUnlocked) {
    return (
      <div className="mb-5 flex flex-col justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50/70 px-4 py-3 text-xs shadow-sm sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-extrabold text-rose-700">
            <Lock className="h-3.5 w-3.5 text-rose-500" />
            고객관리(CRM 팩) 잠김
          </span>
          <span className="font-extrabold text-slate-900">
            고객관리 탭을 활성화하려면 중간계에 연락하세요.
          </span>
          <span className="hidden text-[11px] font-medium text-slate-500 md:inline">
            (내 자사몰과 주문·결제 관리는 100% 정상 운영됩니다)
          </span>
        </div>
        <Link
          href="/admin01/crm"
          className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-xl bg-slate-900 px-3.5 py-1.5 text-[11px] font-extrabold text-amber-300 transition hover:bg-slate-800 sm:self-auto"
        >
          <span>고객관리 탭 확인</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    );
  }

  return (
    <div className="mb-5 flex flex-col justify-between gap-3 rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50/80 via-white to-indigo-50/60 px-4 py-3 text-xs shadow-sm sm:flex-row sm:items-center">
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-extrabold text-emerald-800">
          <CheckCircle2 className="h-3.5 w-3.5" />
          {typeof st?.days_remaining === 'number'
            ? `🧩 CRM 팩 ${packVer} 승인됨 (${st.days_remaining}일간)`
            : `🧩 CRM 팩 ${packVer} 승인됨`}
        </span>
        <span className="font-bold text-slate-800">
          내 자사몰과 주문 · 결제 관리실은 100% 영구 소유됩니다.
        </span>
        <span className="hidden items-center gap-1 text-[11px] font-medium text-slate-500 lg:inline-flex">
          <Puzzle className="h-3 w-3 text-indigo-500" />
          (① 고객관리 CRM · ② 매월 이벤트 · ③ 마케팅 뉴스 이용 가능)
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Link
          href="/admin01/coaching"
          className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-[11px] font-extrabold text-indigo-700 transition hover:bg-indigo-50"
        >
          <CalendarHeart className="h-3.5 w-3.5" />
          이달의 이벤트 · 뉴스
        </Link>
        <Link
          href="/admin01/crm"
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-1.5 text-[11px] font-extrabold text-amber-300 transition hover:bg-slate-800"
        >
          <Users className="h-3.5 w-3.5" />
          고객관리 CRM 열기
        </Link>
      </div>
    </div>
  );
}

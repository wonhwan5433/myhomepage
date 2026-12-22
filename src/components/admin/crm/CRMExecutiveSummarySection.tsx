'use client';

import React from 'react';
import Link from 'next/link';
import {
  Puzzle,
  CalendarHeart,
  Users,
  Coffee,
  Zap,
  Sparkles,
} from 'lucide-react';
import { AUTOMATION_RECIPES } from '@/components/admin/crm/crm-intelligence';
import { CrmWorkspaceSection } from '@/components/admin/crm/crm-workspace-helpers';

export interface CrmExecutiveBriefingSummary {
  totalRevenue: number;
  totalConverted: number;
  roasPercent: number;
  replenishCount: number;
  expectedReplenishRevenue: number;
  stampNearCount: number;
  autoPendingCount: number;
  presetTargetCount: number;
}

interface CRMExecutiveSummarySectionProps {
  isV2: boolean;
  packVerLabel: string;
  daysLeft?: number | null;
  customerCount: number;
  activeRecipeCount: number;
  monthlyEventCount?: number;
  briefingSummary: CrmExecutiveBriefingSummary;
  onSelectWorkspace: (tab: CrmWorkspaceSection) => void;
  coachingHref?: string | null;
  headerExtra?: React.ReactNode;
}

export function CRMExecutiveSummarySection({
  isV2,
  packVerLabel,
  daysLeft,
  customerCount,
  activeRecipeCount,
  monthlyEventCount = 0,
  briefingSummary,
  onSelectWorkspace,
  coachingHref = '/admin01/coaching',
  headerExtra,
}: CRMExecutiveSummarySectionProps) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-sm">
      {/* Level 1 통일 헤더 바 */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-100/90 px-5 py-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center rounded-md bg-slate-900 px-2.5 py-1 text-[10px] font-black tracking-wider text-white uppercase">
            SECTION 01
          </span>
          <h2 className="text-sm font-black text-slate-900">
            실시간 CRM 핵심 현황판
          </h2>
          <span className="hidden h-4 w-px bg-slate-300 sm:inline-block" />
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-2.5 py-0.5 text-[11px] font-extrabold text-white">
            <Puzzle className="h-3 w-3" />
            가두리 CRM 팩 · {packVerLabel}
          </span>
          {typeof daysLeft === 'number' && (
            <span className="text-xs font-bold text-slate-700">
              (이용 기간: {daysLeft}일간)
            </span>
          )}
        </div>

        {(coachingHref || headerExtra) && (
          <div className="flex flex-wrap items-center gap-2">
            {headerExtra}
            {coachingHref && (
              <Link
                href={coachingHref}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-extrabold text-slate-700 shadow-xs transition hover:border-indigo-300 hover:text-indigo-700"
              >
                <CalendarHeart className="h-3.5 w-3.5 text-indigo-600" />
                이달의 이벤트 · 마케팅 뉴스 →
              </Link>
            )}
          </div>
        )}
      </div>

      {/* 4대 메뉴 1:1 현황 요약 카드 (v2.0 전용) */}
      {isV2 && (
        <div className="grid grid-cols-1 gap-3.5 p-5 sm:grid-cols-2 xl:grid-cols-4">
          <button
            type="button"
            onClick={() => onSelectWorkspace('ledger')}
            className="text-left rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/80 to-white p-4 shadow-xs hover:shadow-md hover:border-emerald-300 transition-all cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs font-extrabold text-emerald-800">
              <span className="inline-flex items-center gap-1.5">
                <Users className="w-4 h-4 text-emerald-600" />
                1. 등록 고객 · 수동 발송
              </span>
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px]">
                회수 {briefingSummary.totalRevenue.toLocaleString()}원
              </span>
            </div>
            <div className="text-2xl font-black text-slate-900 mt-1.5">
              총 {customerCount}명
            </div>
            <div className="text-[11px] text-emerald-700 font-semibold mt-1">
              명단 관리 · 성별/연령 수동 선택 발송 →
            </div>
          </button>

          <button
            type="button"
            onClick={() => onSelectWorkspace('preset')}
            className="text-left rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-50/80 to-white p-4 shadow-xs hover:shadow-md hover:border-violet-300 transition-all cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs font-extrabold text-violet-800">
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-violet-600" />
                2. 프리셋 메시지 캠페인
              </span>
              <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px]">
                프리셋 8종{monthlyEventCount > 0 ? ` · 이벤트 ${monthlyEventCount}` : ''}
              </span>
            </div>
            <div className="text-2xl font-black text-slate-900 mt-1.5">
              추천 {briefingSummary.presetTargetCount}명
            </div>
            <div className="text-[11px] text-violet-700 font-semibold mt-1">
              첫구매·미방문·VIP 프리셋 원클릭 발송 →
            </div>
          </button>

          <button
            type="button"
            onClick={() => onSelectWorkspace('automation')}
            className="text-left rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50/80 to-white p-4 shadow-xs hover:shadow-md hover:border-indigo-300 transition-all cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs font-extrabold text-indigo-800">
              <span className="inline-flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-indigo-600" />
                3. 자동 메시지 현황
              </span>
              <span className="rounded-full bg-indigo-600 text-white px-2 py-0.5 text-[10px]">
                선택 ON {activeRecipeCount}/{AUTOMATION_RECIPES.length}개
              </span>
            </div>
            <div className="text-2xl font-black text-slate-900 mt-1.5">
              대상 {briefingSummary.autoPendingCount}명
            </div>
            <div className="text-[11px] text-indigo-700 font-semibold mt-1">
              조건 ON 시 매일 알아서 나가는 무인 케어 →
            </div>
          </button>

          <button
            type="button"
            onClick={() => onSelectWorkspace('loyalty')}
            className="text-left rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50/80 to-white p-4 shadow-xs hover:shadow-md hover:border-amber-300 transition-all cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs font-extrabold text-amber-800">
              <span className="inline-flex items-center gap-1.5">
                <Coffee className="w-4 h-4 text-amber-600" />
                4. 쿠폰 · 포인트 관리
              </span>
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px]">
                보상 임박
              </span>
            </div>
            <div className="text-2xl font-black text-slate-900 mt-1.5">
              {briefingSummary.stampNearCount}명
            </div>
            <div className="text-[11px] text-amber-700 font-semibold mt-1">
              할인쿠폰 제작 · 10칸 스탬프/포인트 적립 →
            </div>
          </button>
        </div>
      )}
    </section>
  );
}

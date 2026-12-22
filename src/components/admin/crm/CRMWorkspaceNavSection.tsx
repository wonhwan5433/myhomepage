'use client';

import React from 'react';
import { Users, Ticket, Zap, Sparkles } from 'lucide-react';
import { CrmWorkspaceSection } from '@/components/admin/crm/crm-workspace-helpers';

export const CRM_WORKSPACE_META: Record<
  CrmWorkspaceSection,
  { num: string; title: string; desc: string }
> = {
  ledger: {
    num: '1번 메뉴',
    title: '수동 · 직접 발송',
    desc: '성별·연령·구매횟수 필터나 체크박스로 손님을 직접 고르고 내용을 작성해 발송합니다.',
  },
  preset: {
    num: '2번 메뉴',
    title: '프리셋 메시지',
    desc: '자동선정 고객 프리셋과 상황별·이달의 이벤트 샘플을 세트로 골라 원클릭 발송합니다.',
  },
  automation: {
    num: '3번 메뉴',
    title: '자동 메시지',
    desc: '원하는 자동발송 조건만 ON 켜두면 이메일·문자·카톡으로 무인 자동 발송됩니다.',
  },
  loyalty: {
    num: '4번 메뉴',
    title: '쿠폰 · 포인트 관리',
    desc: '우리 가게 전용 할인쿠폰을 만들고, 손님별 10칸 도장과 포인트를 적립·관리합니다.',
  },
  studio: {
    num: '2번 메뉴',
    title: '프리셋 메시지',
    desc: '자동선정 고객 프리셋과 상황별·이달의 이벤트 샘플을 세트로 골라 원클릭 발송합니다.',
  },
  roas: {
    num: '3번 메뉴',
    title: '자동 메시지',
    desc: '원하는 자동발송 조건만 ON 켜두면 이메일·문자·카톡으로 무인 자동 발송됩니다.',
  },
  rfm: {
    num: '2번 메뉴',
    title: '프리셋 메시지',
    desc: '자동선정 고객 프리셋과 상황별·이달의 이벤트 샘플을 세트로 골라 원클릭 발송합니다.',
  },
  geo: {
    num: '3번 메뉴',
    title: '자동 메시지',
    desc: '원하는 자동발송 조건만 ON 켜두면 이메일·문자·카톡으로 무인 자동 발송됩니다.',
  },
};

interface CRMWorkspaceNavSectionProps {
  workspaceTab: CrmWorkspaceSection;
  onSelectWorkspace: (tab: CrmWorkspaceSection) => void;
  customerCount: number;
  stampNearCount: number;
  activeRecipeCount: number;
  totalRecipeCount: number;
  monthlyEventCount?: number;
}

export function CRMWorkspaceNavSection({
  workspaceTab,
  onSelectWorkspace,
  customerCount,
  stampNearCount,
  activeRecipeCount,
  totalRecipeCount,
  monthlyEventCount = 0,
}: CRMWorkspaceNavSectionProps) {
  const cards: Array<{
    id: CrmWorkspaceSection;
    active: boolean;
    icon: React.ReactNode;
    title: string;
    badge: string;
    desc: string;
  }> = [
    {
      id: 'ledger',
      active: workspaceTab === 'ledger',
      icon: <Users className="w-4 h-4 shrink-0" />,
      title: '1. 수동 · 직접 발송',
      badge: `총 ${customerCount}명`,
      desc: '명단 관리 · 성별/연령/체크박스로 직접 골라 발송',
    },
    {
      id: 'preset',
      active:
        workspaceTab === 'preset' || workspaceTab === 'studio' || workspaceTab === 'rfm',
      icon: <Sparkles className="w-4 h-4 shrink-0" />,
      title: '2. 프리셋 메시지',
      badge: `프리셋 8종${monthlyEventCount > 0 ? ` · 이벤트 ${monthlyEventCount}` : ''}`,
      desc: '추천 고객 프리셋 + 상황·이달의 이벤트 원클릭 발송',
    },
    {
      id: 'automation',
      active:
        workspaceTab === 'automation' ||
        workspaceTab === 'roas' ||
        workspaceTab === 'geo',
      icon: <Zap className="w-4 h-4 shrink-0" />,
      title: '3. 자동 메시지',
      badge: `선택 ON ${activeRecipeCount}/${totalRecipeCount}`,
      desc: '조건 ON 설정 시 이메일·문자·카톡 무인 자동 발송',
    },
    {
      id: 'loyalty',
      active: workspaceTab === 'loyalty',
      icon: <Ticket className="w-4 h-4 shrink-0" />,
      title: '4. 쿠폰 · 포인트 관리',
      badge: `임박 ${stampNearCount}명`,
      desc: '할인쿠폰 제작 및 10칸 스탬프·포인트 적립 관리',
    },
  ];

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-sm">
      {/* Level 1 통일 헤더 바 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-100/90 px-5 py-3">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center rounded-md bg-slate-900 px-2.5 py-1 text-[10px] font-black tracking-wider text-white uppercase">
            SECTION 02
          </span>
          <h2 className="text-sm font-black text-slate-900">
            4대 단골관리 핵심 메뉴
          </h2>
        </div>
        <span className="text-[11px] font-semibold text-slate-500">
          수동 발송 · 프리셋 캠페인 · 무인 자동화 · 쿠폰/포인트로 역할을 명확히 분리했습니다
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 bg-slate-50/40 p-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <button
            key={card.id}
            type="button"
            onClick={() => onSelectWorkspace(card.id)}
            className={`flex flex-col items-start gap-1.5 rounded-xl border p-4 text-left transition-all cursor-pointer ${
              card.active
                ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                : 'border-slate-200 bg-white text-slate-800 hover:border-indigo-300 hover:bg-indigo-50/50'
            }`}
          >
            <div className="flex w-full items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-black">
                {card.icon}
                <span>{card.title}</span>
              </span>
              <span
                className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                  card.active
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {card.badge}
              </span>
            </div>
            <p
              className={`text-[11.5px] font-medium leading-snug ${
                card.active ? 'text-indigo-100' : 'text-slate-500'
              }`}
            >
              {card.desc}
            </p>
          </button>
        ))}
      </div>
    </section>
  );
}

'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Calendar,
  Copy,
  Check,
  MessageSquare,
  Sparkles,
  Newspaper,
  Megaphone,
  Puzzle,
  Users,
} from 'lucide-react';
import {
  GdrMarketingPostItem,
  GdrMonthlyEventItem,
} from '@/types/store';
import { MembershipGateCard } from '@/components/admin/MembershipGateCard';
import { useAdminData } from '@/components/admin/AdminDataProvider';
import { formatCrmPackBadgeLabel } from '@/lib/crm-pack-sync';

export default function AdminCoachingPage() {
  const router = useRouter();
  const { wallet, dashboard, walletLoading, forcePreviewLock, refreshWallet } = useAdminData();
  const [postFilter, setPostFilter] = useState<'all' | 'technique' | 'news'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (walletLoading && !wallet) {
    return (
      <div className="py-20 text-center text-sm font-bold text-slate-400">
        이달의 추천 이벤트 · 마케팅 뉴스 브리핑을 불러오는 중입니다...
      </div>
    );
  }

  const brandName = wallet?.brandName || dashboard?.brandName || '내 가게';
  const isUnlocked = (wallet ? Boolean(wallet.isUnlocked) : true) && !forcePreviewLock;
  if (!isUnlocked) {
    return (
      <MembershipGateCard
        wallet={wallet}
        isPreviewSimulatingLock={forcePreviewLock}
        onUnlocked={refreshWallet}
      />
    );
  }

  const packVer = formatCrmPackBadgeLabel(wallet?.store?.cohort);
  const daysLeft = wallet?.store?.days_remaining;

  const events: GdrMonthlyEventItem[] = wallet?.monthlyEvents || [];
  const posts: GdrMarketingPostItem[] = wallet?.marketingPosts || [];
  const filteredPosts =
    postFilter === 'all' ? posts : posts.filter((p) => p.category === postFilter);

  const resolveCopy = (raw: string) => raw.replace(/#{brand}/g, brandName);

  const handleSendWithEvent = (ev: GdrMonthlyEventItem) => {
    const resolved = resolveCopy(ev.sms_template);
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('gdr_prefill_sms', resolved);
      sessionStorage.setItem(
        'gdr_prefill_event_meta',
        JSON.stringify({
          id: ev.id,
          target_segment: ev.target_segment,
          title: ev.title,
          sms_template: ev.sms_template,
        })
      );
    }
    router.push('/admin01/crm?openSms=1');
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8 pb-16">
      {/* 플러그인 버전 헤더 바 */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/60 px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-3 py-1 text-[11px] font-extrabold text-white">
            <Puzzle className="h-3.5 w-3.5" />
            가두리 CRM 팩 플러그인 · CRM Pack {packVer}
          </span>
          {typeof daysLeft === 'number' && (
            <span className="font-bold text-indigo-900">
              이용 가능 기간: {daysLeft}일간
            </span>
          )}
        </div>
        <Link
          href="/admin01/crm"
          className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 font-extrabold text-indigo-700 border border-indigo-200 hover:bg-indigo-100 transition"
        >
          <Users className="h-3.5 w-3.5" />
          고객관리 CRM으로 이동 →
        </Link>
      </div>

      {/* 상단 타이틀 */}
      <div>
        <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-3 py-1 text-[11px] font-extrabold text-indigo-800">
          <Sparkles className="h-3.5 w-3.5" />
          이용 기간 · CRM 팩 플러그인 전용 브리핑
        </span>
        <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold text-slate-900">
          매월 추천 이벤트 리스트 & 고객관리 테크닉 · 마케팅 뉴스
        </h1>
        <p className="mt-1 text-xs sm:text-sm text-slate-500">
          중간계 수퍼관리자가 매달 미리 챙겨드리는 시즌 이벤트 문구를 클릭 한 번으로 내 고객관리(CRM) 카카오톡 · 문자 발송창에 불러와 바로 발송해 보세요!
        </p>
      </div>

      {/* 1. 매월 시즌 이벤트 리스트 */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Megaphone className="h-5 w-5 text-indigo-600" />
          <h2 className="text-lg font-extrabold text-slate-900">
            📅 미리 준비하는 이달 · 다음 달 추천 이벤트 리스트
          </h2>
        </div>

        {events.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-400">
            아직 등록된 월간 이벤트가 없습니다.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {events.map((ev) => {
              const resolvedSms = resolveCopy(ev.sms_template);
              return (
                <div
                  key={ev.id}
                  className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4"
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                        <Calendar className="h-3 w-3" />
                        {ev.month_label}
                      </span>
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                        ⏰ {ev.d_day_tag}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                        추천 대상: {ev.target_segment}
                      </span>
                    </div>

                    <h3 className="text-base font-extrabold text-slate-900">{ev.title}</h3>

                    <div className="rounded-2xl border border-slate-200/80 bg-slate-50 p-4 text-xs leading-relaxed text-slate-800 whitespace-pre-wrap">
                      {resolvedSms}
                    </div>

                    {ev.tip && (
                      <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-emerald-950">
                        💡 <strong>고객관리 실전 팁:</strong> {ev.tip}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleSendWithEvent(ev)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-slate-800 cursor-pointer"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      이 문구로 카톡 · 문자 보내기 →
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(resolvedSms);
                        setCopiedId(ev.id);
                        setTimeout(() => setCopiedId(null), 2000);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      {copiedId === ev.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" /> 복사됨
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" /> 문구 복사
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. 실전 고객관리 테크닉 & 마케팅 뉴스 */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Newspaper className="h-5 w-5 text-emerald-600" />
            <h2 className="text-lg font-extrabold text-slate-900">
              💡 실전 고객관리 테크닉 & 자영업 마케팅 뉴스
            </h2>
          </div>

          <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setPostFilter('all')}
              className={`rounded-lg px-3 py-1.5 transition ${
                postFilter === 'all' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              전체 ({posts.length})
            </button>
            <button
              type="button"
              onClick={() => setPostFilter('technique')}
              className={`rounded-lg px-3 py-1.5 transition ${
                postFilter === 'technique'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              💡 고객관리 테크닉
            </button>
            <button
              type="button"
              onClick={() => setPostFilter('news')}
              className={`rounded-lg px-3 py-1.5 transition ${
                postFilter === 'news'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              📰 마케팅 뉴스
            </button>
          </div>
        </div>

        <div className="space-y-4">
          {filteredPosts.map((post) => (
            <article
              key={post.id}
              className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full px-3 py-0.5 text-[11px] font-extrabold ${
                    post.category === 'technique'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  {post.category === 'technique' ? '💡 고객관리 테크닉' : '📰 마케팅 뉴스'}
                </span>
                {post.is_pinned && (
                  <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-[10px] font-bold text-amber-300">
                    📌 필독 추천
                  </span>
                )}
                <span className="text-[11px] text-slate-400">
                  {post.created_at ? post.created_at.slice(0, 10) : ''}
                </span>
              </div>

              <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                {post.title}
              </h3>

              {post.summary && (
                <p className="text-xs sm:text-sm font-bold text-indigo-900 bg-indigo-50/70 rounded-xl px-3.5 py-2.5">
                  핵심 요약: {post.summary}
                </p>
              )}

              <div className="text-xs sm:text-sm leading-relaxed text-slate-700 whitespace-pre-wrap pt-1">
                {post.content}
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

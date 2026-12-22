'use client';

import React from 'react';
import Link from 'next/link';
import {
  Users,
  ShoppingBag,
  Crown,
  AlertTriangle,
  ArrowRight,
  PlugZap,
  MessageSquare,
  MessageCircle,
  Lock,
  Puzzle,
} from 'lucide-react';
import { useAdminData } from '@/components/admin/AdminDataProvider';
import { formatCrmPackBadgeLabel } from '@/lib/crm-pack-sync';

export default function AdminDashboardPage() {
  const { dashboard: data, dashboardLoading, wallet, forcePreviewLock } = useAdminData();

  if (dashboardLoading && !data) {
    return <div className="p-8 text-sm font-semibold text-slate-500">대시보드를 불러오는 중...</div>;
  }
  if (!data) {
    return <div className="p-8 text-sm font-semibold text-slate-500">데이터를 확인할 수 없습니다.</div>;
  }

  const totalSales = data.orders
    .filter((o) => o.status !== 'CANCELLED')
    .reduce((acc, cur) => acc + Number(cur.amount || 0), 0);

  const vipCount = data.customers.filter(
    (c) => c.purchase_count >= 3 || c.total_spent >= 100000
  ).length;

  const sixtyDaysAgo = Date.now() - 60 * 24 * 60 * 60 * 1000;
  const churnRiskCount = data.customers.filter(
    (c) => c.purchase_count > 0 && c.last_order_at && new Date(c.last_order_at).getTime() < sixtyDaysAgo
  ).length;

  const consentedCount = data.customers.filter((c) => c.marketing_consent).length;

  const boardPosts = data.boardPosts || [];
  const totalComments = boardPosts.reduce(
    (acc, post) => acc + (post.comments?.length || 0),
    0
  );
  const pendingInquiries = boardPosts.filter(
    (post) => post.type === 'inquiry' && !post.reply_content
  ).length;
  const photoReviewCount = boardPosts.filter((post) => post.type === 'review').length;

  const isUnlocked = (wallet ? Boolean(wallet.isUnlocked) : true) && !forcePreviewLock;
  const packVer = formatCrmPackBadgeLabel(wallet?.store?.cohort);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* 상단 환영 타이틀 & 엔진 상태 */}
      <div className="flex flex-col justify-between gap-4 rounded-3xl bg-white p-6 shadow-sm border border-slate-200/80 sm:flex-row sm:items-center">
        <div>
          <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-600">
            MY GADOORY COMMAND CENTER
          </span>
          <h1 className="mt-1 text-2xl font-black text-slate-900">
            {data.brandName} 운영 대시보드
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            플랫폼 수수료 없이 100% 내 금고에 쌓이는 고객 자산과 주문 현황입니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          <span
            className={`rounded-full px-3 py-1.5 ${
              data.envStatus.supabaseConnected
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-amber-100 text-amber-800'
            }`}
          >
            DB 금고: {data.envStatus.supabaseConnected ? '🟢 실전연동' : '🟡 체험모드'}
          </span>
          <span
            className={`rounded-full px-3 py-1.5 ${
              data.envStatus.solapiConnected
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-amber-100 text-amber-800'
            }`}
          >
            문자 CRM: {data.envStatus.solapiConnected ? '🟢 실전발송' : '🟡 시뮬레이션'}
          </span>
          <span
            className={`rounded-full px-3 py-1.5 ${
              data.envStatus.tossConnected
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-amber-100 text-amber-800'
            }`}
          >
            토스결제: {data.envStatus.tossConnected ? '🟢 연동완료' : '🟡 체험결제'}
          </span>
          <span
            className={`rounded-full px-3 py-1.5 font-bold ${
              isUnlocked
                ? 'bg-indigo-100 text-indigo-800'
                : 'bg-rose-100 text-rose-800'
            }`}
          >
            CRM 팩: {isUnlocked ? `🟢 ${packVer} 가동` : '🔴 미연동'}
          </span>
        </div>
      </div>

      {data.dbWarning && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs font-bold text-amber-900">
          ⚠️ {data.dbWarning}{' '}
          <Link href="/admin01/settings" className="underline">
            [시동키 설정 페이지로 이동]
          </Link>
        </div>
      )}

      {/* 핵심 지표 4대 카드 */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">누적 가두리 고객</span>
            <Users className="h-5 w-5 text-emerald-600" />
          </div>
          <p className="mt-3 text-3xl font-black text-slate-900">{data.customers.length}명</p>
          <p className="mt-1 text-xs text-slate-500">
            마케팅 문자 수신동의 <strong>{consentedCount}명</strong>
          </p>
        </div>

        <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">총 주문 매출액</span>
            <ShoppingBag className="h-5 w-5 text-blue-600" />
          </div>
          <p className="mt-3 text-3xl font-black text-slate-900">
            {totalSales.toLocaleString()}원
          </p>
          <p className="mt-1 text-xs text-slate-500">총 {data.orders.length}건의 주문 누적</p>
        </div>

        <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">👑 찐단골 VIP 고객</span>
            <Crown className="h-5 w-5 text-amber-500" />
          </div>
          <p className="mt-3 text-3xl font-black text-slate-900">{vipCount}명</p>
          <Link
            href="/admin01/crm?segment=vip"
            className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-emerald-600 hover:underline"
          >
            {isUnlocked ? 'VIP 전용 시크릿 문자 보내기' : '🔒 고객관리 탭에서 확인'}{' '}
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">🚨 60일 이탈위기 단골</span>
            <AlertTriangle className="h-5 w-5 text-rose-500" />
          </div>
          <p className="mt-3 text-3xl font-black text-rose-600">{churnRiskCount}명</p>
          <Link
            href="/admin01/crm?segment=churn"
            className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-rose-600 hover:underline"
          >
            {isUnlocked ? '복귀 쿠폰 문자로 깨우기' : '🔒 고객관리 탭에서 확인'}{' '}
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </div>

      {/* 이달의 추천 이벤트 & 고객관리 테크닉 · 마케팅 뉴스 바로가기 */}
      <div
        className={`flex flex-col justify-between gap-4 rounded-3xl border p-6 shadow-sm sm:flex-row sm:items-center ${
          isUnlocked
            ? 'border-indigo-200 bg-gradient-to-r from-indigo-50/80 via-white to-emerald-50/60'
            : 'border-slate-200 bg-slate-100/70'
        }`}
      >
        <div>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white ${
              isUnlocked ? 'bg-indigo-600' : 'bg-slate-600'
            }`}
          >
            <Puzzle className="h-3 w-3" />
            기본 탑재 · 가두리 CRM 팩 플러그인 ({packVer})
          </span>
          <h2 className="mt-1.5 text-base font-extrabold text-slate-900">
            📅 이달의 추천 이벤트 리스트 & 실전 고객관리 테크닉 · 마케팅 뉴스
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            {isUnlocked
              ? '미리 준비하는 시즌별 이벤트 문구를 원클릭으로 불러와 단골 문자를 보내고, 최신 자영업 마케팅 노하우를 확인하세요.'
              : '고객관리 탭을 활성화하려면 중간계에 연락하세요. 승인 즉시 이벤트·마케팅 뉴스도 함께 열립니다.'}
          </p>
        </div>

        <Link
          href={isUnlocked ? '/admin01/coaching' : '/admin01/crm'}
          className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold text-white transition ${
            isUnlocked
              ? 'bg-indigo-600 hover:bg-indigo-500'
              : 'bg-slate-800 hover:bg-slate-700'
          }`}
        >
          {!isUnlocked && <Lock className="h-3.5 w-3.5 text-rose-300" />}
          <span>{isUnlocked ? '이벤트 · 마케팅 뉴스 보기' : '고객관리 탭 활성화 안내'}</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* 커뮤니티 · 포토리뷰 · 댓글 현황 카드 */}
      <div className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm sm:flex-row sm:items-center">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
            <MessageCircle className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              🗣️ 커뮤니티 · 포토리뷰 · 댓글 현황
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              전체 게시글 <strong className="text-slate-900">{boardPosts.length}건</strong> ·
              실시간 댓글 <strong className="text-indigo-600">{totalComments}개</strong> ·
              포토리뷰 <strong className="text-slate-900">{photoReviewCount}건</strong> ·
              미답변 문의{' '}
              <strong className={pendingInquiries > 0 ? 'text-rose-600' : 'text-emerald-600'}>
                {pendingInquiries}건
              </strong>
            </p>
          </div>
        </div>

        <Link
          href="/admin01/board"
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-extrabold text-white transition hover:bg-slate-800"
        >
          <span>커뮤니티 · 댓글 관리실 바로가기</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* 하단 2열: 최근 주문 내역 & 최근 문자 CRM 발송 내역 */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold text-slate-900">📦 최근 들어온 주문</h2>
            <Link
              href="/admin01/orders"
              className="text-xs font-bold text-slate-500 hover:text-slate-900"
            >
              전체 주문 관리 →
            </Link>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-400">
                  <th className="pb-2.5 font-bold">주문번호</th>
                  <th className="pb-2.5 font-bold">고객명</th>
                  <th className="pb-2.5 font-bold">주문상품</th>
                  <th className="pb-2.5 font-bold text-right">결제금액</th>
                  <th className="pb-2.5 font-bold text-center">상태</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.orders.slice(0, 5).map((ord) => (
                  <tr key={ord.id}>
                    <td className="py-3 font-mono font-semibold text-slate-600">
                      {ord.order_number}
                    </td>
                    <td className="py-3 font-bold text-slate-900">{ord.customer_name}</td>
                    <td className="py-3 text-slate-600">
                      {ord.product_name} ({ord.quantity}개)
                    </td>
                    <td className="py-3 text-right font-extrabold text-slate-900">
                      {Number(ord.amount).toLocaleString()}원
                    </td>
                    <td className="py-3 text-center">
                      <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
                        {ord.status === 'PAID'
                          ? '결제완료'
                          : ord.status === 'SHIPPING'
                          ? '배송중'
                          : ord.status === 'COMPLETED'
                          ? '거래완료'
                          : '취소됨'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* 최근 문자 발송 기록 & 시동키 안내 */}
        <div className="space-y-6">
          <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-slate-900">💬 최근 문자 발송 기록</h2>
              <MessageSquare className="h-4 w-4 text-slate-400" />
            </div>

            <div className="mt-4 space-y-3">
              {data.crmLogs.length === 0 ? (
                <p className="text-xs text-slate-400">아직 발송한 마케팅 문자가 없습니다.</p>
              ) : (
                data.crmLogs.slice(0, 3).map((log) => (
                  <div key={log.id} className="rounded-2xl bg-slate-50 p-3.5 text-xs">
                    <div className="flex items-center justify-between font-bold text-slate-800">
                      <span>{log.segment_name}</span>
                      <span className="text-emerald-600">{log.recipient_count}명 발송</span>
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-slate-600">{log.message}</p>
                  </div>
                ))
              )}
            </div>
          </div>

          {!data.envStatus.allConnected && (
            <div className="rounded-3xl bg-slate-900 p-6 text-white shadow-md">
              <div className="flex items-center gap-2 text-amber-400">
                <PlugZap className="h-5 w-5" />
                <span className="text-xs font-extrabold">실전 개통 안내</span>
              </div>
              <h3 className="mt-2 text-base font-extrabold">
                내 쇼핑몰 꾸미기가 끝났다면 마지막 키를 꽂아보세요!
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                현재는 API 키 없이도 모든 기능을 체험할 수 있는 연습 모드입니다. 키를 넣으면 즉시 실전 DB와 결제가 작동합니다.
              </p>
              <Link
                href="/admin01/settings"
                className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-3 text-xs font-extrabold text-white hover:bg-emerald-400"
              >
                시동키(.env) 연결하러 가기 <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}


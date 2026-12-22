'use client';

import React, { useEffect, useState } from 'react';
import {
  Eye,
  MousePointerClick,
  TrendingUp,
  Smartphone,
  Monitor,
  Trophy,
  RefreshCw,
  Crown,
} from 'lucide-react';
import {
  ProductItem,
  CustomerProfile,
  OrderRecord,
  DailyVisitMetric,
  ProductClickMetric,
} from '@/types/store';

interface StatsPayload {
  brandName: string;
  products: ProductItem[];
  customers: CustomerProfile[];
  orders: OrderRecord[];
  dailyMetrics: DailyVisitMetric[];
  productClicks: ProductClickMetric[];
}

export default function AdminStatsPage() {
  const [data, setData] = useState<StatsPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const loadStats = async () => {
    setLoading(true);
    const res = await fetch('/api/stats');
    const json = await res.json();
    setData(json);
    setLoading(false);
  };

  useEffect(() => {
    loadStats();
  }, []);

  if (loading || !data) {
    return <div className="p-8 text-sm font-semibold text-slate-500">통계 리포트를 집계하는 중...</div>;
  }

  const totalVisitors = data.dailyMetrics.reduce((acc, m) => acc + m.visitors, 0);
  const totalPageViews = data.dailyMetrics.reduce((acc, m) => acc + m.pageViews, 0);
  const totalMobile = data.dailyMetrics.reduce((acc, m) => acc + m.mobile, 0);
  const totalDesktop = data.dailyMetrics.reduce((acc, m) => acc + m.desktop, 0);
  const totalClicks = data.productClicks.reduce((acc, c) => acc + c.clicks, 0);

  const validOrders = data.orders.filter((o) => o.status !== 'CANCELLED');
  const totalRevenue = validOrders.reduce((acc, o) => acc + Number(o.amount || 0), 0);
  const avgOrderValue =
    validOrders.length > 0 ? Math.round(totalRevenue / validOrders.length) : 0;
  const conversionRate =
    totalVisitors > 0 ? ((validOrders.length / totalVisitors) * 100).toFixed(1) : '0.0';

  const mobileRatio =
    totalMobile + totalDesktop > 0
      ? Math.round((totalMobile / (totalMobile + totalDesktop)) * 100)
      : 75;

  const maxDailyVisitors = Math.max(...data.dailyMetrics.map((d) => d.visitors), 1);

  // 상품별 클릭수 + 주문건수 + 매출 종합 랭킹
  const productRanking = data.products
    .map((prod) => {
      const clicks =
        data.productClicks.find((pc) => pc.productId === prod.id)?.clicks || 0;
      const prodOrders = validOrders.filter((o) => o.product_id === prod.id);
      const orderCount = prodOrders.reduce((acc, o) => acc + Number(o.quantity || 1), 0);
      const revenue = prodOrders.reduce((acc, o) => acc + Number(o.amount || 0), 0);
      return {
        ...prod,
        clicks,
        orderCount,
        revenue,
      };
    })
    .sort((a, b) => b.revenue - a.revenue || b.clicks - a.clicks);

  const vipCount = data.customers.filter(
    (c) => c.purchase_count >= 3 || c.total_spent >= 100000
  ).length;
  const regularCount = data.customers.filter(
    (c) => c.purchase_count >= 1 && !(c.purchase_count >= 3 || c.total_spent >= 100000)
  ).length;
  const newbieCount = data.customers.filter((c) => c.purchase_count === 0).length;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* 상단 헤더 */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-600">
            REAL-TIME STORE ANALYTICS
          </span>
          <h1 className="mt-0.5 text-2xl font-black text-slate-900">
            {data.brandName} 경영 · 통계 리포트
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            쇼핑몰 실제 방문자 수, 상품 클릭 관심도, 구매 전환율 및 단골 매출 비중을 실시간으로 분석합니다.
          </p>
        </div>

        <button
          type="button"
          onClick={loadStats}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" /> 실시간 새로고침
        </button>
      </div>

      {/* 4대 핵심 퍼널 카드 */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">누적 방문자 (UV)</span>
            <Eye className="h-5 w-5 text-blue-600" />
          </div>
          <p className="mt-3 text-3xl font-black text-slate-900">
            {totalVisitors.toLocaleString()}명
          </p>
          <p className="mt-1 text-xs text-slate-400">
            총 페이지뷰 {totalPageViews.toLocaleString()}회
          </p>
        </div>

        <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">상품 구매클릭 관심도</span>
            <MousePointerClick className="h-5 w-5 text-indigo-600" />
          </div>
          <p className="mt-3 text-3xl font-black text-slate-900">
            {totalClicks.toLocaleString()}회
          </p>
          <p className="mt-1 text-xs text-slate-400">
            쇼핑몰 [바로 구매하기] 클릭 누적
          </p>
        </div>

        <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">평균 객단가 (AOV)</span>
            <TrendingUp className="h-5 w-5 text-emerald-600" />
          </div>
          <p className="mt-3 text-3xl font-black text-slate-900">
            {avgOrderValue.toLocaleString()}원
          </p>
          <p className="mt-1 text-xs text-slate-400">
            구매 전환율 <strong>{conversionRate}%</strong>
          </p>
        </div>

        <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">모바일 접속 비중</span>
            <Smartphone className="h-5 w-5 text-amber-500" />
          </div>
          <p className="mt-3 text-3xl font-black text-slate-900">{mobileRatio}%</p>
          <p className="mt-1 text-xs text-slate-400">
            PC 접속 {100 - mobileRatio}% · 스마트폰 최적화 완료
          </p>
        </div>
      </div>

      {/* 일자별 방문 추이 그래프 & 단골 등급 분포 */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* 일자별 방문 바 차트 */}
        <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm lg:col-span-7">
          <h2 className="text-base font-extrabold text-slate-900">
            📊 최근 일자별 쇼핑몰 방문자 추이
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            내 쇼핑몰 웹페이지에 접속할 때마다 오늘 막대가 실시간으로 올라갑니다!
          </p>

          <div className="mt-8 flex h-48 items-end justify-between gap-3 pt-4">
            {data.dailyMetrics.slice(-7).map((day) => {
              const heightPct = Math.max(
                12,
                Math.round((day.visitors / maxDailyVisitors) * 100)
              );
              return (
                <div key={day.date} className="flex flex-1 flex-col items-center gap-2">
                  <span className="text-[11px] font-extrabold text-slate-700">
                    {day.visitors}명
                  </span>
                  <div className="flex h-32 w-full items-end justify-center rounded-xl bg-slate-100 p-1">
                    <div
                      className="w-full rounded-lg bg-emerald-500 transition-all duration-500"
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span className="font-mono text-[11px] text-slate-400">
                    {day.date.slice(5)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* 고객 등급 및 접속 환경 분석 */}
        <div className="space-y-6 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm lg:col-span-5">
          <div>
            <h2 className="flex items-center gap-1.5 text-base font-extrabold text-slate-900">
              <Crown className="h-4 w-4 text-amber-500" /> 가두리 고객 등급 분포
            </h2>
            <div className="mt-4 space-y-3 text-xs">
              <div>
                <div className="mb-1 flex justify-between font-bold">
                  <span>👑 찐단골 VIP (3회 이상)</span>
                  <span className="text-emerald-700">{vipCount}명</span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-emerald-500"
                    style={{
                      width: `${Math.round(
                        (vipCount / Math.max(data.customers.length, 1)) * 100
                      )}%`,
                    }}
                  />
                </div>
              </div>

              <div>
                <div className="mb-1 flex justify-between font-bold">
                  <span>🛍️ 일반 구매 고객 (1~2회)</span>
                  <span className="text-blue-700">{regularCount}명</span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-blue-500"
                    style={{
                      width: `${Math.round(
                        (regularCount / Math.max(data.customers.length, 1)) * 100
                      )}%`,
                    }}
                  />
                </div>
              </div>

              <div>
                <div className="mb-1 flex justify-between font-bold">
                  <span>🌱 가입 후 미구매 관심고객</span>
                  <span className="text-amber-700">{newbieCount}명</span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-amber-400"
                    style={{
                      width: `${Math.round(
                        (newbieCount / Math.max(data.customers.length, 1)) * 100
                      )}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-5">
            <h3 className="text-xs font-extrabold text-slate-700">접속 기기 비율</h3>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div className="flex items-center gap-2.5 rounded-2xl bg-slate-50 p-3">
                <Smartphone className="h-5 w-5 text-emerald-600" />
                <div>
                  <p className="text-sm font-black text-slate-900">{mobileRatio}%</p>
                  <p className="text-[11px] text-slate-500">스마트폰 ({totalMobile}회)</p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 rounded-2xl bg-slate-50 p-3">
                <Monitor className="h-5 w-5 text-blue-600" />
                <div>
                  <p className="text-sm font-black text-slate-900">{100 - mobileRatio}%</p>
                  <p className="text-[11px] text-slate-500">데스크톱 ({totalDesktop}회)</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 효자 판매상품 TOP 성과표 */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <Trophy className="h-5 w-5 text-amber-500" />
          <h2 className="text-base font-extrabold text-slate-900">
            상품별 클릭 · 판매 성과 리포트
          </h2>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-400">
                <th className="pb-3 font-bold">순위</th>
                <th className="pb-3 font-bold">상품명</th>
                <th className="pb-3 font-bold text-right">판매 단가</th>
                <th className="pb-3 font-bold text-center">구매버튼 클릭수</th>
                <th className="pb-3 font-bold text-center">실제 판매수량</th>
                <th className="pb-3 font-bold text-right">누적 매출 기여액</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {productRanking.map((item, idx) => (
                <tr key={item.id} className="hover:bg-slate-50/70">
                  <td className="py-3.5 font-black text-slate-900">{idx + 1}위</td>
                  <td className="py-3.5">
                    <div className="flex items-center gap-3">
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        className="h-10 w-10 rounded-lg object-cover"
                      />
                      <div>
                        <p className="font-bold text-slate-900">{item.name}</p>
                        <p className="text-[11px] text-slate-400">{item.badge}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3.5 text-right font-semibold text-slate-700">
                    {item.price.toLocaleString()}원
                  </td>
                  <td className="py-3.5 text-center font-bold text-indigo-600">
                    {item.clicks.toLocaleString()}회
                  </td>
                  <td className="py-3.5 text-center font-bold text-slate-800">
                    {item.orderCount}개
                  </td>
                  <td className="py-3.5 text-right text-sm font-black text-emerald-700">
                    {item.revenue.toLocaleString()}원
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}


'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Coffee,
  Coins,
  Gift,
  Minus,
  Plus,
  Search,
  Sparkles,
  Ticket,
  Trash2,
} from 'lucide-react';
import {
  CUSTOM_COUPONS_STORAGE_KEY,
  CrmCustomer,
  SECRET_COUPON_PRESETS,
  SecretCouponPreset,
  isStampNearGoal,
} from './crm-intelligence';

interface CRMLoyaltyAndCouponCenterProps {
  customers: CrmCustomer[];
  brandName: string;
  onCustomerUpdated: () => Promise<void> | void;
  onOpenKiosk: () => void;
  onSendWithCoupon?: (couponCode: string, benefitText: string) => void;
}

const STORAGE_KEY_CUSTOM_COUPONS = CUSTOM_COUPONS_STORAGE_KEY;

type LoyaltyFilter = 'all' | 'near_goal' | 'points';

export function CRMLoyaltyAndCouponCenter({
  customers,
  brandName,
  onCustomerUpdated,
  onOpenKiosk,
  onSendWithCoupon,
}: CRMLoyaltyAndCouponCenterProps) {
  const [customCoupons, setCustomCoupons] = useState<SecretCouponPreset[]>([]);
  const [showNewCouponForm, setShowNewCouponForm] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [newDiscount, setNewDiscount] = useState('3000');
  const [newBenefitText, setNewBenefitText] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [loyaltyFilter, setLoyaltyFilter] = useState<LoyaltyFilter>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  useEffect(() => {
    let localList: SecretCouponPreset[] = [];
    try {
      const raw = localStorage.getItem(STORAGE_KEY_CUSTOM_COUPONS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          localList = parsed;
          setCustomCoupons(parsed);
        }
      }
    } catch {
      // ignore localStorage errors
    }

    fetch('/api/customers?catalog=1')
      .then((r) => r.json())
      .then((d) => {
        if (d?.ok && Array.isArray(d.customCoupons) && d.customCoupons.length > 0) {
          const fromServer: SecretCouponPreset[] = d.customCoupons.map(
            (cp: { code: string; label: string; discount?: number }) => ({
              code: cp.code,
              label: cp.label,
              discount: cp.discount ?? 3000,
              benefitText:
                cp.discount && cp.discount > 0
                  ? `${Number(cp.discount).toLocaleString()}원 특별 할인`
                  : cp.label,
            })
          );
          const mergedMap = new Map<string, SecretCouponPreset>();
          for (const item of localList) mergedMap.set(item.code, item);
          for (const item of fromServer) mergedMap.set(item.code, item);
          const merged = Array.from(mergedMap.values());
          setCustomCoupons(merged);
          try {
            localStorage.setItem(STORAGE_KEY_CUSTOM_COUPONS, JSON.stringify(merged));
            window.dispatchEvent(new Event('gdr-custom-coupons-updated'));
          } catch {}
        }
      })
      .catch(() => {});
  }, []);

  const allCoupons = useMemo(() => {
    const customCodes = new Set(customCoupons.map((c) => c.code));
    const presetsFiltered = SECRET_COUPON_PRESETS.filter((p) => !customCodes.has(p.code));
    return [...presetsFiltered, ...customCoupons];
  }, [customCoupons]);

  const handleAddCustomCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = newCode.trim().toUpperCase().replace(/\s+/g, '');
    if (!cleanCode || !newLabel.trim()) return;
    const discountAmount = Math.max(0, Number(newDiscount || 0));

    const nextEntry: SecretCouponPreset = {
      code: cleanCode,
      label: newLabel.trim(),
      discount: discountAmount,
      benefitText:
        newBenefitText.trim() ||
        (discountAmount > 0 ? `${discountAmount.toLocaleString()}원 특별 할인` : newLabel.trim()),
    };

    const nextList = [...customCoupons.filter((c) => c.code !== cleanCode), nextEntry];
    setCustomCoupons(nextList);
    try {
      localStorage.setItem(STORAGE_KEY_CUSTOM_COUPONS, JSON.stringify(nextList));
      window.dispatchEvent(new Event('gdr-custom-coupons-updated'));
    } catch {
      // ignore
    }

    try {
      await fetch('/api/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'upsert-coupon',
          code: cleanCode,
          label: nextEntry.label,
          discount: discountAmount,
        }),
      });
    } catch {
      // ignore network fallback
    }

    setNewCode('');
    setNewLabel('');
    setNewDiscount('3000');
    setNewBenefitText('');
    setShowNewCouponForm(false);
    setFeedback({
      ok: true,
      msg: `커스텀 쿠폰 [${cleanCode}] (${discountAmount.toLocaleString()}원 할인)이 쿠폰북과 쇼핑몰 결제창에 등록되었습니다.`,
    });
  };

  const handleDeleteCustomCoupon = async (code: string) => {
    const nextList = customCoupons.filter((c) => c.code !== code);
    setCustomCoupons(nextList);
    try {
      localStorage.setItem(STORAGE_KEY_CUSTOM_COUPONS, JSON.stringify(nextList));
      window.dispatchEvent(new Event('gdr-custom-coupons-updated'));
    } catch {
      // ignore
    }
    try {
      await fetch('/api/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete-coupon', code }),
      });
    } catch {}
  };

  const loyaltyStats = useMemo(() => {
    const totalPoints = customers.reduce((acc, c) => acc + Number(c.points || 0), 0);
    const totalStamps = customers.reduce((acc, c) => acc + Number(c.stamps || 0), 0);
    const nearGoalCount = customers.filter((c) => isStampNearGoal(c, 8)).length;
    const avgStamps =
      customers.length > 0 ? (totalStamps / customers.length).toFixed(1) : '0.0';
    return { totalPoints, totalStamps, nearGoalCount, avgStamps };
  }, [customers]);

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return customers
      .filter((c) => {
        if (loyaltyFilter === 'near_goal' && !isStampNearGoal(c, 8)) return false;
        if (loyaltyFilter === 'points' && (c.points || 0) <= 0) return false;
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          (c.phone || '').toLowerCase().includes(q) ||
          (c.coupons || []).some((cp) => cp.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => (b.stamps || 0) - (a.stamps || 0) || (b.points || 0) - (a.points || 0));
  }, [customers, searchQuery, loyaltyFilter]);

  const patchCustomerLoyalty = async (
    customer: CrmCustomer,
    patch: { stamps?: number; points?: number; coupons?: string[] },
    successMsg: string
  ) => {
    setBusyId(customer.id);
    setFeedback(null);
    try {
      const res = await fetch('/api/customers', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: customer.id,
          ...patch,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ ok: false, msg: data.error || '적립 반영에 실패했습니다.' });
        return;
      }
      setFeedback({ ok: true, msg: successMsg });
      await onCustomerUpdated();
    } catch {
      setFeedback({ ok: false, msg: '네트워크 오류로 적립을 저장하지 못했습니다.' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* 상단 요약 + 3초 적립기 배너 */}
      <div className="rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 via-orange-50/70 to-white p-5 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 border border-amber-300 px-3 py-1 text-xs font-extrabold text-amber-900">
              <Coffee className="w-3.5 h-3.5" />
              쿠폰북 · 10칸 도장 스탬프 · 포인트 로열티 센터
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              우리 가게 할인쿠폰 제작부터 10칸 도장 스탬프 · 포인트 적립까지 한 곳에서 관리하세요
            </h2>
            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-slate-600">
              <span>
                보유 총 포인트:{' '}
                <strong className="text-amber-800">{loyaltyStats.totalPoints.toLocaleString()}P</strong>
              </span>
              <span>·</span>
              <span>
                고객 평균 스탬프: <strong className="text-slate-900">{loyaltyStats.avgStamps}개</strong>
              </span>
              <span>·</span>
              <span>
                보상 임박(8개+):{' '}
                <strong className="text-orange-700">{loyaltyStats.nearGoalCount}명</strong>
              </span>
              <span>·</span>
              <span>
                등록 쿠폰: <strong className="text-indigo-700">{allCoupons.length}종</strong>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenKiosk}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white px-4 py-2.5 text-xs font-extrabold shadow-sm transition-colors cursor-pointer"
            >
              <Gift className="w-4 h-4" />
              특정 단골 스페셜 포인트 즉시 지급
            </button>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-bold flex items-center justify-between ${
            feedback.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          <span>{feedback.msg}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[11px] underline opacity-80 cursor-pointer"
          >
            닫기
          </button>
        </div>
      )}

      {/* 섹션 1: 시크릿 쿠폰북 & 나만의 쿠폰 생성기 */}
      <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold text-gray-900 flex items-center gap-2">
              <Ticket className="w-4 h-4 text-purple-600" />
              단골 시크릿 쿠폰북 ({allCoupons.length}종)
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              여기서 만든 할인 쿠폰은 [1. 고객 선택 · 직접 발송]과 [2. 자동 메시지 설정]의 쿠폰 연결 목록에 자동으로 반영됩니다.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowNewCouponForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-purple-200 bg-purple-50 hover:bg-purple-100 px-3.5 py-2 text-xs font-extrabold text-purple-800 transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {showNewCouponForm ? '입력 폼 닫기' : '+ 나만의 쿠폰 만들기'}
          </button>
        </div>

        {showNewCouponForm && (
          <form
            onSubmit={handleAddCustomCoupon}
            className="rounded-2xl border border-purple-200 bg-purple-50/40 p-4 grid grid-cols-1 md:grid-cols-5 gap-3 items-end"
          >
            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">
                쿠폰 코드 (영문/숫자)
              </label>
              <input
                type="text"
                required
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                placeholder="예: COFFEE20"
                className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-xs font-bold uppercase focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">
                쿠폰 이름
              </label>
              <input
                type="text"
                required
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="예: 시그니처 3,000원 할인"
                className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">
                실제 결제 할인액(원)
              </label>
              <input
                type="number"
                min={0}
                step={500}
                required
                value={newDiscount}
                onChange={(e) => setNewDiscount(e.target.value)}
                placeholder="3000"
                className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">
                고객 안내 문구
              </label>
              <input
                type="text"
                value={newBenefitText}
                onChange={(e) => setNewBenefitText(e.target.value)}
                placeholder="예: 단골 전용 3,000원 즉시 할인"
                className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 text-xs font-extrabold transition-colors cursor-pointer"
            >
              쿠폰북·결제창에 저장
            </button>
          </form>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {allCoupons.map((coupon) => {
            const holderCount = customers.filter((c) =>
              (c.coupons || []).includes(coupon.code)
            ).length;
            const isCustom = customCoupons.some((c) => c.code === coupon.code);

            return (
              <div
                key={coupon.code}
                className="rounded-2xl border border-gray-200 bg-gradient-to-br from-white to-slate-50/80 p-4 flex flex-col justify-between gap-3 hover:border-purple-300 transition-colors"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-lg bg-slate-900 text-amber-300 px-2.5 py-1 text-xs font-extrabold tracking-wide">
                      <Ticket className="w-3 h-3" />
                      {coupon.code}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-full bg-purple-50 border border-purple-200 text-purple-800 px-2 py-0.5 text-[11px] font-bold">
                        보유 {holderCount}명
                      </span>
                      {isCustom && (
                        <button
                          type="button"
                          onClick={() => handleDeleteCustomCoupon(coupon.code)}
                          className="text-gray-400 hover:text-rose-600 p-1 cursor-pointer"
                          title="커스텀 쿠폰 삭제"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="text-sm font-extrabold text-gray-900">{coupon.label}</div>
                  <div className="text-xs text-gray-500">{coupon.benefitText}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 섹션 2: 전 고객 10칸 스탬프 · 포인트 원클릭 적립 보드 */}
      <div className="rounded-2xl border border-gray-200 bg-white shadow-sm overflow-hidden">
        <div className="p-5 border-b border-gray-100 flex flex-col md:flex-row md:items-center md:justify-between gap-3 bg-gray-50/70">
          <div>
            <h3 className="text-base font-extrabold text-gray-900 flex items-center gap-2">
              <Coins className="w-4 h-4 text-amber-600" />
              단골 스탬프(10칸) · 포인트 실시간 적립 & 보상 보드
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              버튼 클릭 즉시 고객 DB에 적립되며, 스탬프 10개가 찬 단골은 원클릭으로 감사 보상(3,000P + SECRET3000 쿠폰)으로 전환할 수 있습니다.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="단골 이름 · 연락처 · 쿠폰"
                className="pl-8 pr-3 py-1.5 rounded-xl border border-gray-300 bg-white text-xs w-48 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <button
              type="button"
              onClick={() => setLoyaltyFilter('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                loyaltyFilter === 'all'
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-gray-200 text-gray-600'
              }`}
            >
              전체
            </button>
            <button
              type="button"
              onClick={() => setLoyaltyFilter('near_goal')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                loyaltyFilter === 'near_goal'
                  ? 'bg-orange-600 text-white'
                  : 'bg-orange-50 border border-orange-200 text-orange-800'
              }`}
            >
              ☕ 8개+ 완주임박 ({loyaltyStats.nearGoalCount})
            </button>
            <button
              type="button"
              onClick={() => setLoyaltyFilter('points')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                loyaltyFilter === 'points'
                  ? 'bg-amber-600 text-white'
                  : 'bg-amber-50 border border-amber-200 text-amber-800'
              }`}
            >
              포인트 보유자
            </button>
          </div>
        </div>

        <div className="divide-y divide-gray-100">
          {filteredCustomers.length === 0 ? (
            <div className="p-10 text-center text-sm text-gray-400">
              조건에 맞는 고객이 없습니다.
            </div>
          ) : (
            filteredCustomers.map((customer) => {
              const stamps = Number(customer.stamps || 0);
              const points = Number(customer.points || 0);
              const coupons = customer.coupons || [];
              const isBusy = busyId === customer.id;
              const isNearGoal = stamps >= 8;
              const isGoalReached = stamps >= 10;

              return (
                <div
                  key={customer.id}
                  className={`p-4 sm:px-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4 transition-colors ${
                    isGoalReached
                      ? 'bg-amber-50/40'
                      : isNearGoal
                        ? 'bg-orange-50/20'
                        : 'hover:bg-gray-50/70'
                  }`}
                >
                  {/* 고객 프로필 + 보유 쿠폰 */}
                  <div className="xl:w-64 shrink-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-extrabold text-gray-900">
                        {customer.name}
                      </span>
                      <span className="text-xs text-gray-500">{customer.phone}</span>
                      {isGoalReached ? (
                        <span className="rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px] font-extrabold">
                          🎁 10개 달성! 보상 대기
                        </span>
                      ) : isNearGoal ? (
                        <span className="rounded-full bg-orange-100 text-orange-800 px-2 py-0.5 text-[10px] font-extrabold">
                          🔥 완주 {10 - stamps}개 전
                        </span>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap text-xs">
                      <span className="font-extrabold text-amber-700">
                        💰 {points.toLocaleString()}P
                      </span>
                      {coupons.map((cp) => (
                        <span
                          key={cp}
                          className="rounded-md bg-purple-50 border border-purple-200 px-1.5 py-0.5 text-[10px] font-bold text-purple-800"
                        >
                          🎟️ {cp}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* 중앙 10칸 도장판 */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5">
                      {Array.from({ length: 10 }).map((_, idx) => {
                        const filled = idx < stamps;
                        return (
                          <div
                            key={idx}
                            className={`w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-extrabold border transition-all ${
                              filled
                                ? 'bg-amber-500 border-amber-600 text-white shadow-2xs'
                                : 'bg-gray-50 border-gray-200 text-gray-300'
                            }`}
                          >
                            {filled ? '☕' : idx + 1}
                          </div>
                        );
                      })}
                    </div>
                    <span className="text-xs font-extrabold text-gray-700 ml-1">
                      {stamps}/10
                      {stamps > 10 && (
                        <span className="text-emerald-700 ml-1">(+{stamps - 10} 초과)</span>
                      )}
                    </span>
                  </div>

                  {/* 우측 원클릭 적립 액션 */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        patchCustomerLoyalty(
                          customer,
                          { stamps: stamps + 1, points: points + 500 },
                          `${customer.name}님 스탬프 +1 & 500P 적립 완료 (총 ${stamps + 1}개)`
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white px-3 py-1.5 text-xs font-extrabold transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      1 스탬프 (+500P)
                    </button>
                    <button
                      type="button"
                      disabled={isBusy || stamps <= 0}
                      onClick={() =>
                        patchCustomerLoyalty(
                          customer,
                          { stamps: Math.max(0, stamps - 1) },
                          `${customer.name}님 스탬프 1개 차감 완료`
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-40 text-gray-700 px-2.5 py-1.5 text-xs font-bold cursor-pointer"
                      title="스탬프 1개 차감"
                    >
                      <Minus className="w-3.5 h-3.5" />1
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        patchCustomerLoyalty(
                          customer,
                          { points: points + 1000 },
                          `${customer.name}님 1,000P 보너스 지급 완료`
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 disabled:opacity-50 text-amber-900 px-2.5 py-1.5 text-xs font-bold cursor-pointer"
                    >
                      +1,000P
                    </button>
                    {isGoalReached && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          patchCustomerLoyalty(
                            customer,
                            {
                              stamps: stamps - 10,
                              points: points + 3000,
                              coupons: Array.from(new Set([...coupons, 'SECRET3000'])),
                            },
                            `🎁 ${customer.name}님 스탬프 10개 보상(3,000P + SECRET3000) 전환 완료!`
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-3 py-1.5 text-xs font-extrabold shadow-xs cursor-pointer"
                      >
                        <Gift className="w-3.5 h-3.5" />
                        10개 보상 전환
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

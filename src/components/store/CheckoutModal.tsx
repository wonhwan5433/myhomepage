'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  X,
  CreditCard,
  ShieldCheck,
  CheckCircle2,
  Minus,
  Plus,
  Sparkles,
  Gift,
  Coins,
  TicketPercent,
  Loader2,
  Lock,
} from 'lucide-react';
import { ProductItem } from '@/types/store';

interface CouponOption {
  code: string;
  label: string;
  discount: number;
}

interface CustomerBenefitLookup {
  found: boolean;
  maskedName: string;
  phone: string;
  points: number;
  stamps: number;
  purchaseCount: number;
  hasPassword?: boolean;
  coupons: CouponOption[];
}

interface CheckoutModalProps {
  product: ProductItem | null;
  onClose: () => void;
  brandName: string;
  primaryColor: string;
  isStudioMode?: boolean;
  isCartOrder?: boolean;
  onOrderSuccess?: (result: {
    orderNumber: string;
    earnedPoints: number;
    earnedStamps: number;
    isCartOrder?: boolean;
  }) => void;
}

const COUPON_DISCOUNT_MAP: Record<string, { label: string; discount: number }> = {
  WELCOME3000: { label: '신규 웰컴 3,000원 할인', discount: 3000 },
  SECRET3000: { label: '단골 시크릿 3,000원 할인', discount: 3000 },
  BIRTHDAY5000: { label: '생일 축하 5,000원 할인', discount: 5000 },
  WINBACK5000: { label: '컴백 특전 5,000원 할인', discount: 5000 },
  FREESHIP: { label: '무료배송 3,000원 할인', discount: 3000 },
  STAMP10_3000: { label: '스탬프 10개 달성 3,000원 보상', discount: 3000 },
  VIP20: { label: 'VIP 시크릿 5,000원 할인', discount: 5000 },
  CART5PCT: { label: '장바구니 5% 추가할인 (2,000원)', discount: 2000 },
  REVIEW2000P: { label: '포토후기 2,000원 할인', discount: 2000 },
  POINTBONUS: { label: '포인트 더블혜택 2,000원 할인', discount: 2000 },
  WEEKEND15: { label: '금요·주말 타임특가 3,000원 할인', discount: 3000 },
};

const QUICK_SHIPPING_MEMOS = [
  '문 앞에 놓아주세요',
  '배송 전 연락 바랍니다',
  '부재 시 경비실에 맡겨주세요',
  '택배함에 넣어주세요',
];

const CHECKOUT_STORAGE_KEY = 'gadoory_checkout_customer_v1';

function formatKoreanPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 11);
  if (digits.length < 4) return digits;
  if (digits.length < 8) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  if (digits.length <= 10) return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
}

export default function CheckoutModal({
  product,
  onClose,
  brandName,
  primaryColor,
  isStudioMode = false,
  isCartOrder = false,
  onOrderSuccess,
}: CheckoutModalProps) {
  const [quantity, setQuantity] = useState(1);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [shippingMemo, setShippingMemo] = useState('');
  const [marketingConsent, setMarketingConsent] = useState(true);
  const [loading, setLoading] = useState(false);
  const [tossClientKey, setTossClientKey] = useState('');

  // 단골 혜택(포인트·스탬프·쿠폰) 조회 상태
  const [benefit, setBenefit] = useState<CustomerBenefitLookup | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupNotice, setLookupNotice] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [selectedCouponCode, setSelectedCouponCode] = useState('');
  const [usedPoints, setUsedPoints] = useState(0);
  const [verifiedPhoneDigits, setVerifiedPhoneDigits] = useState('');
  const [pointAuthPassword, setPointAuthPassword] = useState('');
  const [pointAuthBusy, setPointAuthBusy] = useState(false);
  const [pointAuthError, setPointAuthError] = useState('');
  const [serverCouponMap, setServerCouponMap] = useState<
    Record<string, { label: string; discount: number }>
  >({});

  const [orderDone, setOrderDone] = useState<{
    orderNumber: string;
    amount: number;
    earnedPoints: number;
    earnedStamps: number;
    remainingPoints: number;
    remainingStamps: number;
    appliedDiscount: number;
  } | null>(null);
  const [error, setError] = useState('');

  // 저장된 고객 주문 정보 불러오기
  useEffect(() => {
    try {
      const saved = localStorage.getItem(CHECKOUT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.name) setCustomerName(String(parsed.name));
        if (parsed?.phone) setCustomerPhone(formatKoreanPhone(String(parsed.phone)));
        if (parsed?.address) setShippingAddress(String(parsed.address));
        if (parsed?.memo) setShippingMemo(String(parsed.memo));
      }
    } catch {
      // ignore storage read error
    }
  }, []);

  useEffect(() => {
    setQuantity(1);
    setOrderDone(null);
    setError('');
    setSelectedCouponCode('');
    setCouponInput('');
    setUsedPoints(0);
    setPointAuthPassword('');
    setPointAuthError('');
    fetch('/api/customer-auth', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (d?.authenticated && d?.customer?.phone) {
          const digits = String(d.customer.phone).replace(/\D/g, '');
          setVerifiedPhoneDigits(digits);
          setCustomerName((prev) => prev || String(d.customer.name || ''));
          setCustomerPhone((prev) => prev || formatKoreanPhone(String(d.customer.phone)));
        } else {
          setVerifiedPhoneDigits('');
        }
      })
      .catch(() => {});
    fetch('/api/orders')
      .then((r) => r.json())
      .then((d) => {
        setTossClientKey(d?.publicTossClientKey || '');
      })
      .catch(() => {});
    fetch('/api/customers?catalog=1')
      .then((r) => r.json())
      .then((d) => {
        if (d?.ok && Array.isArray(d.coupons)) {
          const nextMap: Record<string, { label: string; discount: number }> = {};
          for (const cp of d.coupons) {
            if (cp?.code) {
              nextMap[String(cp.code).toUpperCase()] = {
                label: String(cp.label || cp.code),
                discount: Number(cp.discount || 0),
              };
            }
          }
          setServerCouponMap(nextMap);
        }
      })
      .catch(() => {});
  }, [product]);

  const lookupBenefit = useCallback(async (phoneValue: string, showEmptyError = false) => {
    const digits = phoneValue.replace(/\D/g, '');
    if (digits.length < 10) {
      if (showEmptyError) {
        setLookupNotice('휴대폰 번호 10~11자리를 입력한 뒤 조회해 주세요.');
      }
      setBenefit(null);
      return;
    }

    setLookupLoading(true);
    setLookupNotice('');
    try {
      const res = await fetch(`/api/customers?phone=${encodeURIComponent(digits)}`);
      const data = await res.json();
      if (res.ok && data?.ok && data?.benefit) {
        setBenefit(data.benefit as CustomerBenefitLookup);
        if (!data.benefit.found) {
          setLookupNotice('신규 고객이시네요! 주문 완료 시 스탬프 +1 & 3% 포인트가 첫 적립됩니다.');
          setUsedPoints(0);
        } else {
          setLookupNotice(
            `${data.benefit.maskedName || '단골'}님 혜택 조회 완료 · 보유 ${Number(
              data.benefit.points || 0
            ).toLocaleString()}P / 스탬프 ${data.benefit.stamps || 0}/10`
          );
        }
      } else {
        setBenefit(null);
        if (showEmptyError) setLookupNotice('혜택 조회 중 잠시 오류가 발생했습니다.');
      }
    } catch {
      setBenefit(null);
      if (showEmptyError) setLookupNotice('네트워크 상태로 혜택을 불러오지 못했습니다.');
    } finally {
      setLookupLoading(false);
    }
  }, []);

  // 번호 10~11자리 입력 완료 시 자동 단골 혜택 조회
  useEffect(() => {
    if (!product) return;
    const digits = customerPhone.replace(/\D/g, '');
    if (digits.length < 10) {
      setBenefit(null);
      setLookupNotice('');
      setUsedPoints(0);
      return;
    }
    const timer = setTimeout(() => {
      void lookupBenefit(customerPhone, false);
    }, 280);
    return () => clearTimeout(timer);
  }, [customerPhone, product, lookupBenefit]);

  const subtotalAmount = product ? product.price * quantity : 0;
  const appliedCouponCode = selectedCouponCode.trim().toUpperCase();

  const couponDiscount = useMemo(() => {
    if (!appliedCouponCode) return 0;
    const matchedOwned = benefit?.coupons?.find((c) => c.code.toUpperCase() === appliedCouponCode);
    const catalogDef = serverCouponMap[appliedCouponCode] || COUPON_DISCOUNT_MAP[appliedCouponCode];
    const rawDiscount = matchedOwned?.discount ?? catalogDef?.discount ?? 0;
    return Math.min(subtotalAmount, Math.max(0, rawDiscount));
  }, [appliedCouponCode, benefit, serverCouponMap, subtotalAmount]);

  const maxPointsUsable = useMemo(() => {
    if (!benefit?.found) return 0;
    const afterCoupon = Math.max(0, subtotalAmount - couponDiscount);
    return Math.min(Math.max(0, benefit.points || 0), afterCoupon);
  }, [benefit, subtotalAmount, couponDiscount]);

  const effectiveUsedPoints = Math.min(Math.max(0, Math.floor(usedPoints || 0)), maxPointsUsable);
  const currentPhoneDigits = customerPhone.replace(/\D/g, '');
  const isPointUsageVerified =
    effectiveUsedPoints === 0 ||
    (verifiedPhoneDigits.length >= 10 && currentPhoneDigits === verifiedPhoneDigits);
  const totalAmount = Math.max(0, subtotalAmount - couponDiscount - effectiveUsedPoints);
  const expectedEarnPoints = Math.floor(totalAmount * 0.03);

  const handleVerifyPointUsage = async () => {
    if (!pointAuthPassword) {
      setPointAuthError('단골 계정 비밀번호를 입력해 주세요.');
      return;
    }
    setPointAuthBusy(true);
    setPointAuthError('');
    try {
      const res = await fetch('/api/customer-auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'login',
          identifier: formatKoreanPhone(customerPhone),
          password: pointAuthPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPointAuthError(data.error || '비밀번호가 일치하지 않습니다.');
      } else {
        setVerifiedPhoneDigits(currentPhoneDigits);
        setPointAuthPassword('');
      }
    } catch {
      setPointAuthError('본인확인 중 오류가 발생했습니다.');
    } finally {
      setPointAuthBusy(false);
    }
  };

  const persistCheckoutDraft = () => {
    try {
      localStorage.setItem(
        CHECKOUT_STORAGE_KEY,
        JSON.stringify({
          name: customerName.trim(),
          phone: formatKoreanPhone(customerPhone),
          address: shippingAddress.trim(),
          memo: shippingMemo.trim(),
        })
      );
    } catch {
      // ignore storage write error
    }
  };

  const handleApplyCouponInput = () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setSelectedCouponCode('');
      return;
    }
    const isKnown =
      Boolean(serverCouponMap[code]) ||
      Boolean(COUPON_DISCOUNT_MAP[code]) ||
      Boolean(benefit?.coupons?.some((c) => c.code.toUpperCase() === code));
    if (!isKnown) {
      setError(`유효한 시크릿 쿠폰 코드가 아닙니다. (${code})`);
      return;
    }
    setError('');
    setSelectedCouponCode(code);
  };

  if (!product) return null;

  // 1) 키 연결 전이거나 스튜디오 체험 모드 결제
  const handleDirectOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || customerPhone.replace(/\D/g, '').length < 10) {
      setError('주문자 성함과 올바른 휴대폰 번호를 입력해 주세요.');
      return;
    }
    if (effectiveUsedPoints > 0 && !isPointUsageVerified) {
      setError('보유 포인트를 사용하려면 아래 단골 비밀번호 본인확인을 먼저 완료해 주세요.');
      return;
    }
    setError('');
    setLoading(true);
    persistCheckoutDraft();

    try {
      const formattedPhone = formatKoreanPhone(customerPhone);
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: customerName.trim(),
          customerPhone: formattedPhone,
          shippingAddress: shippingAddress.trim(),
          shippingMemo: shippingMemo.trim(),
          marketingConsent,
          productId: product.id,
          productName: product.name,
          quantity,
          amount: totalAmount,
          originalAmount: subtotalAmount,
          usedPoints: effectiveUsedPoints,
          couponCode: appliedCouponCode || undefined,
          allowDirectTest: Boolean(isStudioMode),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || '결제 처리 중 오류가 발생했습니다.');
      } else {
        const resultPayload = {
          orderNumber: data.order?.order_number || `GD-${Date.now()}`,
          amount: data.order?.amount ?? totalAmount,
          earnedPoints: Number(data.earnedPoints ?? expectedEarnPoints),
          earnedStamps: Number(data.earnedStamps ?? 1),
          remainingPoints: Number(data.remainingPoints ?? 0),
          remainingStamps: Number(data.remainingStamps ?? 1),
          appliedDiscount: Number(data.appliedDiscount ?? couponDiscount + effectiveUsedPoints),
        };
        setOrderDone(resultPayload);
        onOrderSuccess?.({
          orderNumber: resultPayload.orderNumber,
          earnedPoints: resultPayload.earnedPoints,
          earnedStamps: resultPayload.earnedStamps,
          isCartOrder,
        });
      }
    } catch {
      setError('주문 통신 오류가 발생했습니다.');
    } finally {
      setLoading(false);
    }
  };

  // 2) 토스페이먼츠 키가 연결된 경우 실제 토스 결제창 호출
  const handleTossPayment = async () => {
    if (!customerName.trim() || customerPhone.replace(/\D/g, '').length < 10) {
      setError('주문자 성함과 올바른 휴대폰 번호를 먼저 입력해 주세요.');
      return;
    }
    if (effectiveUsedPoints > 0 && !isPointUsageVerified) {
      setError('보유 포인트를 사용하려면 아래 단골 비밀번호 본인확인을 먼저 완료해 주세요.');
      return;
    }
    if (totalAmount < 100) {
      setError('토스페이먼츠 카드/간편결제는 최소 100원 이상부터 결제할 수 있습니다. 포인트/쿠폰 사용량을 조정해 주세요.');
      return;
    }

    setError('');
    setLoading(true);
    persistCheckoutDraft();

    try {
      const formattedPhone = formatKoreanPhone(customerPhone);
      const { loadTossPayments } = await import('@tosspayments/tosspayments-sdk');
      const tossPayments = await loadTossPayments(tossClientKey);
      const payment = tossPayments.payment({
        customerKey: `cust_${customerPhone.replace(/\D/g, '') || 'guest'}`,
      });

      const orderId = `GD-${Date.now()}`;
      // 성공 리다이렉트 시 주문·혜택·장바구니 비우기 정보를 전달
      sessionStorage.setItem(
        'gadoory_pending_order',
        JSON.stringify({
          customerName: customerName.trim(),
          customerPhone: formattedPhone,
          shippingAddress: shippingAddress.trim(),
          shippingMemo: shippingMemo.trim(),
          marketingConsent,
          productId: product.id,
          productName: product.name,
          quantity,
          amount: totalAmount,
          originalAmount: subtotalAmount,
          usedPoints: effectiveUsedPoints,
          couponCode: appliedCouponCode || undefined,
          clearCart: Boolean(isCartOrder),
        })
      );

      await payment.requestPayment({
        method: 'CARD',
        amount: {
          currency: 'KRW',
          value: totalAmount,
        },
        orderId,
        orderName: quantity > 1 ? `${product.name} (${quantity}개)` : product.name,
        successUrl: `${window.location.origin}/payment/success`,
        failUrl: `${window.location.origin}/payment/fail`,
        customerName: customerName.trim(),
        customerMobilePhone: customerPhone.replace(/\D/g, ''),
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '토스 결제창을 열지 못했습니다.';
      setError(msg);
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="주문 창 닫기"
          className="absolute right-4 top-4 rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-5 w-5" />
        </button>

        {orderDone ? (
          <div className="p-8 text-center">
            <div
              className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full text-white"
              style={{ backgroundColor: primaryColor }}
            >
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-600">
              ORDER COMPLETED
            </p>
            <h3 className="mt-1 text-2xl font-extrabold text-slate-900">
              주문이 정상 접수되었습니다!
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              주문번호 <span className="font-mono font-bold text-slate-900">{orderDone.orderNumber}</span> · 결제금액{' '}
              <strong className="text-slate-900">{orderDone.amount.toLocaleString()}원</strong>
            </p>

            {/* 단골 리워드 자동 적립 결과 배지 */}
            <div className="mt-5 grid grid-cols-2 gap-2.5 text-left">
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-800">
                  <Coins className="h-3.5 w-3.5" />
                  이번 주문 포인트 적립
                </div>
                <p className="mt-1 text-lg font-extrabold text-amber-900">
                  +{orderDone.earnedPoints.toLocaleString()}P
                </p>
                <p className="text-[11px] text-amber-700">
                  누적 잔여 {orderDone.remainingPoints.toLocaleString()}P
                </p>
              </div>
              <div className="rounded-2xl border border-violet-200 bg-violet-50 p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-violet-800">
                  <Gift className="h-3.5 w-3.5" />
                  스탬프 자동 적립
                </div>
                <p className="mt-1 text-lg font-extrabold text-violet-900">
                  +{orderDone.earnedStamps}개 적립
                </p>
                <p className="text-[11px] text-violet-700">
                  현재 스탬프 {orderDone.remainingStamps}/10개
                </p>
              </div>
            </div>

            <div className="mt-4 rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4 text-left text-xs leading-relaxed text-emerald-950">
              🎉 <strong>주문이 정상적으로 접수되었습니다!</strong>
              {orderDone.appliedDiscount > 0 && (
                <>
                  <br />
                  쿠폰·포인트 할인 <strong>-{orderDone.appliedDiscount.toLocaleString()}원</strong>이 적용되었습니다.
                </>
              )}
              <br />
              주문 확인 및 배송 안내는 입력하신 연락처로 순차 안내해 드립니다.
            </div>

            <div className="mt-6">
              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-xl py-3.5 text-sm font-bold text-white"
                style={{ backgroundColor: primaryColor }}
              >
                쇼핑몰로 돌아가기
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleDirectOrder} className="p-6 sm:p-7">
            <div className="text-xs font-bold text-slate-400">{brandName} 안전결제</div>
            <h3 className="mt-0.5 text-xl font-extrabold text-slate-900">
              {isCartOrder ? '장바구니 통합 주문 / 결제' : '주문 / 결제하기'}
            </h3>

            {/* 선택한 상품 요약 */}
            <div className="mt-4 flex items-center gap-4 rounded-2xl bg-slate-50 p-3.5">
              <img
                src={product.imageUrl}
                alt={product.name}
                className="h-16 w-16 rounded-xl object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-slate-900">{product.name}</p>
                {product.summary && (
                  <p className="truncate text-[11px] text-slate-500">{product.summary}</p>
                )}
                <p className="mt-0.5 text-sm font-extrabold" style={{ color: primaryColor }}>
                  {product.price.toLocaleString()}원
                </p>
              </div>
              {!isCartOrder && (
                <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2 py-1">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="p-1 text-slate-500 hover:text-slate-900"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-5 text-center text-sm font-bold">{quantity}</span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(99, q + 1))}
                    className="p-1 text-slate-500 hover:text-slate-900"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>

            {error && (
              <div className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-xs font-medium text-red-600">
                {error}
              </div>
            )}

            <div className="mt-5 space-y-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">주문자 성함 *</label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="홍길동"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">휴대폰 번호 *</label>
                  <div className="flex gap-1.5">
                    <input
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(formatKoreanPhone(e.target.value))}
                      placeholder="010-1234-5678"
                      className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => lookupBenefit(customerPhone, true)}
                      disabled={lookupLoading}
                      title="번호로 보유 포인트·쿠폰 조회"
                      className="shrink-0 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                    >
                      {lookupLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : '혜택조회'}
                    </button>
                  </div>
                </div>
              </div>

              {/* 단골 포인트 · 시크릿 쿠폰 1클릭 적용 섹션 */}
              <div className="rounded-2xl border border-amber-200/80 bg-amber-50/50 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-extrabold text-amber-950">
                    <TicketPercent className="h-4 w-4 text-amber-600" />
                    단골 포인트 · 시크릿 쿠폰 할인
                  </span>
                  {benefit?.found && (
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-amber-700 shadow-2xs">
                      보유 {benefit.points.toLocaleString()}P · ☕ {benefit.stamps}/10
                    </span>
                  )}
                </div>

                {lookupNotice && (
                  <p className="mt-1.5 text-[11px] font-medium text-amber-800">{lookupNotice}</p>
                )}

                {/* 보유 쿠폰 원클릭 선택 칩 */}
                {benefit?.found && benefit.coupons.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {benefit.coupons.map((cp) => {
                      const active = appliedCouponCode === cp.code.toUpperCase();
                      return (
                        <button
                          key={cp.code}
                          type="button"
                          onClick={() => {
                            setSelectedCouponCode(active ? '' : cp.code);
                            setCouponInput(active ? '' : cp.code);
                          }}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                            active
                              ? 'border-amber-600 bg-amber-600 text-white'
                              : 'border-amber-200 bg-white text-amber-900 hover:bg-amber-100/60'
                          }`}
                        >
                          🎟️ {cp.code} (-{cp.discount.toLocaleString()}원)
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* 시크릿 쿠폰 직접 입력 & 포인트 사용 */}
                <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="쿠폰코드 (예: WELCOME3000)"
                      className="min-w-0 flex-1 rounded-xl border border-amber-200 bg-white px-2.5 py-1.5 text-xs font-medium uppercase focus:border-amber-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleApplyCouponInput}
                      className="shrink-0 rounded-xl bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800"
                    >
                      적용
                    </button>
                  </div>

                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      min={0}
                      max={maxPointsUsable}
                      step={100}
                      disabled={!benefit?.found || maxPointsUsable === 0}
                      value={effectiveUsedPoints || ''}
                      onChange={(e) => setUsedPoints(Math.max(0, Number(e.target.value || 0)))}
                      placeholder={benefit?.found ? `포인트 사용 (최대 ${maxPointsUsable}P)` : '번호 입력 후 조회'}
                      className="min-w-0 flex-1 rounded-xl border border-amber-200 bg-white px-2.5 py-1.5 text-xs font-medium disabled:bg-slate-100 disabled:text-slate-400 focus:border-amber-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={!benefit?.found || maxPointsUsable === 0}
                      onClick={() =>
                        setUsedPoints(effectiveUsedPoints === maxPointsUsable ? 0 : maxPointsUsable)
                      }
                      className="shrink-0 rounded-xl border border-amber-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-amber-800 hover:bg-amber-100 disabled:opacity-40"
                    >
                      {effectiveUsedPoints > 0 && effectiveUsedPoints === maxPointsUsable ? '해제' : '전액'}
                    </button>
                  </div>
                </div>

                {effectiveUsedPoints > 0 && !isPointUsageVerified && (
                  <div className="mt-2.5 rounded-xl border border-amber-300 bg-white p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-amber-950">
                        <Lock className="h-3.5 w-3.5 text-amber-600" />
                        포인트 사용 본인확인 (타인 도용 방지)
                      </span>
                      <span className="text-[10px] font-semibold text-slate-400">
                        {effectiveUsedPoints.toLocaleString()}P 차감 예정
                      </span>
                    </div>
                    {benefit?.found && benefit.hasPassword === false ? (
                      <p className="text-[11px] font-medium text-amber-800 leading-relaxed">
                        비밀번호가 아직 설정되지 않은 기존 간편단골 계정입니다. 상단{' '}
                        <strong>[로그인 · 내 혜택] → 비밀번호 찾기</strong>로 메일 재설정하거나 매장에 임시비밀번호 발급을 요청한 뒤 포인트를 사용하실 수 있습니다. (쿠폰 할인 및 일반 결제는 바로 가능)
                      </p>
                    ) : (
                      <>
                        <div className="flex gap-1.5">
                          <input
                            type="password"
                            value={pointAuthPassword}
                            onChange={(e) => {
                              setPointAuthPassword(e.target.value);
                              if (pointAuthError) setPointAuthError('');
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                void handleVerifyPointUsage();
                              }
                            }}
                            placeholder="단골 계정 비밀번호 입력"
                            className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs focus:border-slate-900 focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={pointAuthBusy}
                            onClick={handleVerifyPointUsage}
                            className="shrink-0 rounded-xl bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                          >
                            {pointAuthBusy ? '확인 중...' : '비밀번호 확인'}
                          </button>
                        </div>
                        {pointAuthError && (
                          <p className="text-[11px] font-bold text-rose-600">{pointAuthError}</p>
                        )}
                      </>
                    )}
                  </div>
                )}

                {effectiveUsedPoints > 0 && isPointUsageVerified && (
                  <p className="mt-2 text-[11px] font-bold text-emerald-700">
                    ✓ 본인확인 완료 · {effectiveUsedPoints.toLocaleString()}P 즉시 할인 적용됨
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">배송지 주소</label>
                <input
                  type="text"
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  placeholder="예: 서울시 성동구 연무장길 42 (매장 픽업 시 비워두세요)"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">배송 · 매장 요청사항</label>
                <input
                  type="text"
                  value={shippingMemo}
                  onChange={(e) => setShippingMemo(e.target.value)}
                  placeholder="요청사항을 선택하거나 직접 입력하세요"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs focus:border-slate-900 focus:outline-none"
                />
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {QUICK_SHIPPING_MEMOS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setShippingMemo(preset)}
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                        shippingMemo === preset
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl bg-slate-50 px-3.5 py-3">
                <input
                  type="checkbox"
                  checked={marketingConsent}
                  onChange={(e) => setMarketingConsent(e.target.checked)}
                  className="h-4 w-4 rounded accent-slate-900"
                />
                <span className="text-xs font-medium text-slate-700">
                  단골 재구매 할인쿠폰 및 주문 알림 문자 받기 (권장)
                </span>
              </label>
            </div>

            {/* 투명한 결제 내역 + 적립 예정 배지 */}
            <div className="mt-5 space-y-1.5 border-t border-slate-100 pt-4 text-xs">
              <div className="flex items-center justify-between text-slate-500">
                <span>상품 금액</span>
                <span>{subtotalAmount.toLocaleString()}원</span>
              </div>
              {couponDiscount > 0 && (
                <div className="flex items-center justify-between font-medium text-rose-600">
                  <span>쿠폰 할인 ({appliedCouponCode})</span>
                  <span>-{couponDiscount.toLocaleString()}원</span>
                </div>
              )}
              {effectiveUsedPoints > 0 && (
                <div className="flex items-center justify-between font-medium text-rose-600">
                  <span>단골 포인트 사용</span>
                  <span>-{effectiveUsedPoints.toLocaleString()}P</span>
                </div>
              )}
              <div className="flex items-center justify-between pt-1.5">
                <div>
                  <span className="text-sm font-bold text-slate-700">최종 결제 금액</span>
                  <p className="text-[11px] font-semibold text-emerald-600">
                    🎁 구매 확정 시 스탬프 +1개 & +{expectedEarnPoints.toLocaleString()}P 적립 예정
                  </p>
                </div>
                <span className="text-2xl font-extrabold text-slate-900">
                  {totalAmount.toLocaleString()}원
                </span>
              </div>
            </div>

            <div className="mt-5 space-y-2.5">
              {tossClientKey ? (
                <>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleTossPayment}
                    className="flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-bold text-white shadow-lg transition hover:opacity-95 disabled:opacity-50"
                    style={{ backgroundColor: primaryColor }}
                  >
                    <CreditCard className="h-4 w-4" />
                    토스페이먼츠 카드/간편결제 ({totalAmount.toLocaleString()}원)
                  </button>
                  {isStudioMode && (
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full rounded-xl border border-slate-200 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      빠른 주문 테스트 (결제창 생략하고 DB 적재만 확인)
                    </button>
                  )}
                </>
              ) : (
                <button
                  type="submit"
                  disabled={loading}
                  className="flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-bold text-white shadow-lg transition hover:opacity-95 disabled:opacity-50"
                  style={{ backgroundColor: primaryColor }}
                >
                  <Sparkles className="h-4 w-4" />
                  {loading
                    ? '주문 처리 중...'
                    : `${totalAmount.toLocaleString()}원 주문하기 (체험 결제 모드)`}
                </button>
              )}
            </div>

            <div className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5" />
              {tossClientKey
                ? '토스페이먼츠 안전결제 연동됨'
                : '체험 결제 모드로 안전하게 주문이 접수됩니다.'}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

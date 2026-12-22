'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { CheckCircle2, Loader2, AlertCircle, Sparkles } from 'lucide-react';

function PaymentSuccessContent() {
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<'loading' | 'done' | 'error'>('loading');
  const [message, setMessage] = useState('결제 승인을 처리하고 있습니다...');
  const [rewardInfo, setRewardInfo] = useState<{
    earnedPoints: number;
    earnedStamps: number;
    remainingPoints: number;
    remainingStamps: number;
  } | null>(null);

  useEffect(() => {
    const paymentKey = searchParams.get('paymentKey');
    const orderId = searchParams.get('orderId');
    const amount = Number(searchParams.get('amount') || 0);

    if (!paymentKey || !orderId || !amount) {
      setStatus('error');
      setMessage('결제 승인 파라미터가 올바르지 않습니다.');
      return;
    }

    let pending: Record<string, unknown> = {};
    try {
      const raw = sessionStorage.getItem('gadoory_pending_order');
      if (raw) pending = JSON.parse(raw);
    } catch {
      // ignore
    }

    fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: pending.customerName || '방문고객',
        customerPhone: pending.customerPhone || '010-0000-0000',
        shippingAddress: pending.shippingAddress || '',
        shippingMemo: pending.shippingMemo || '',
        marketingConsent: pending.marketingConsent ?? true,
        productId: pending.productId || 'prod-1',
        productName: pending.productName || '주문상품',
        quantity: pending.quantity || 1,
        amount,
        originalAmount: pending.originalAmount ?? amount,
        usedPoints: pending.usedPoints ?? 0,
        couponCode: pending.couponCode || '',
        paymentKey,
        orderId,
      }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || '승인 실패');
        sessionStorage.removeItem('gadoory_pending_order');
        if (pending.clearCart) {
          try {
            localStorage.removeItem('gadoory_cart_v1');
          } catch {
            // ignore
          }
        }
        setRewardInfo({
          earnedPoints: Number(data.earnedPoints || 0),
          earnedStamps: Number(data.earnedStamps || 1),
          remainingPoints: Number(data.remainingPoints || 0),
          remainingStamps: Number(data.remainingStamps || 1),
        });
        setStatus('done');
        setMessage(`주문번호 ${data.order.order_number} 결제가 최종 완료되었습니다!`);
      })
      .catch((err) => {
        setStatus('error');
        setMessage(err.message || '결제 승인 중 문제가 발생했습니다.');
      });
  }, [searchParams]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-xl">
        {status === 'loading' && (
          <>
            <Loader2 className="mx-auto h-12 w-12 animate-spin text-slate-900" />
            <h1 className="mt-4 text-xl font-bold text-slate-900">토스페이먼츠 승인 확인 중</h1>
            <p className="mt-2 text-sm text-slate-500">{message}</p>
          </>
        )}

        {status === 'done' && (
          <>
            <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-600" />
            <h1 className="mt-4 text-2xl font-extrabold text-slate-900">결제가 완료되었습니다!</h1>
            <p className="mt-2 text-sm text-slate-600">{message}</p>

            {rewardInfo && (
              <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-left text-xs text-emerald-950 space-y-1">
                <p className="font-extrabold inline-flex items-center gap-1.5 text-emerald-800">
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  단골 적립 혜택이 자동 반영되었습니다!
                </p>
                <p>
                  • 이번 주문 적립: <strong>+{rewardInfo.earnedPoints.toLocaleString()}P</strong> ·{' '}
                  <strong>스탬프 +{rewardInfo.earnedStamps}개</strong>
                </p>
                <p>
                  • 현재 보유 현황: <strong>{rewardInfo.remainingPoints.toLocaleString()}P</strong> ·{' '}
                  <strong>스탬프 {rewardInfo.remainingStamps}/10개</strong>
                </p>
              </div>
            )}

            <div className="mt-6">
              <Link
                href="/"
                className="block w-full rounded-xl bg-slate-900 py-3.5 text-center text-sm font-bold text-white hover:bg-slate-800"
              >
                쇼핑몰 홈으로 돌아가기
              </Link>
            </div>
          </>
        )}

        {status === 'error' && (
          <>
            <AlertCircle className="mx-auto h-14 w-14 text-red-500" />
            <h1 className="mt-4 text-xl font-bold text-slate-900">결제 승인 확인 필요</h1>
            <p className="mt-2 text-sm text-red-600">{message}</p>
            <Link
              href="/"
              className="mt-6 inline-block w-full rounded-xl bg-slate-900 py-3 text-sm font-bold text-white"
            >
              쇼핑몰로 돌아가기
            </Link>
          </>
        )}
      </div>
    </div>
  );
}

export default function PaymentSuccessPage() {
  return (
    <Suspense fallback={<div className="p-10 text-center text-sm">결제 확인 중...</div>}>
      <PaymentSuccessContent />
    </Suspense>
  );
}

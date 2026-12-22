import { NextResponse } from 'next/server';
import { readCustomerSessionFromRequest } from '@/lib/customer-auth';
import { createOrderAndAccumulateCrm, updateOrderStatus } from '@/lib/data-engine';
import { getEffectiveEnvKeys, getEnvStatusSummary } from '@/lib/env-status';
import { requireStoreAdminResponse } from '@/lib/store-admin-auth';
import { OrderStatus } from '@/types/store';

export async function GET() {
  const keys = getEffectiveEnvKeys();
  const status = getEnvStatusSummary();
  return NextResponse.json({
    publicTossClientKey: keys.NEXT_PUBLIC_TOSS_CLIENT_KEY,
    tossConnected: status.tossConnected,
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      customerName,
      customerPhone,
      shippingAddress,
      shippingMemo,
      marketingConsent,
      productId,
      productName,
      quantity,
      amount,
      originalAmount,
      usedPoints,
      couponCode,
      paymentKey,
      orderId,
      allowDirectTest,
    } = body as {
      customerName?: string;
      customerPhone?: string;
      shippingAddress?: string;
      shippingMemo?: string;
      marketingConsent?: boolean;
      productId?: string;
      productName?: string;
      quantity?: number;
      amount?: number;
      originalAmount?: number;
      usedPoints?: number;
      couponCode?: string;
      paymentKey?: string;
      orderId?: string;
      allowDirectTest?: boolean;
    };

    const safeName = (customerName || '').trim().slice(0, 60);
    const safePhone = (customerPhone || '').trim().slice(0, 30);
    const safeAddress = (shippingAddress || '').trim().slice(0, 300);
    const safeMemo = (shippingMemo || '').trim().slice(0, 200);
    const safeProductId = (productId || '').trim().slice(0, 80);
    const safeProductName = (productName || '').trim().slice(0, 160);

    const parsedQty = Number(quantity ?? 1);
    const parsedAmount = Number(amount);
    const parsedOriginal = originalAmount !== undefined ? Number(originalAmount) : parsedAmount;
    const parsedUsedPoints = Number(usedPoints ?? 0);

    if (!safeName || !safePhone || !safeProductId || !safeProductName) {
      return NextResponse.json(
        { error: '주문자 이름, 연락처, 상품 정보가 필요합니다.' },
        { status: 400 }
      );
    }

    if (!Number.isInteger(parsedQty) || parsedQty < 1 || parsedQty > 999) {
      return NextResponse.json(
        { error: '주문 수량은 1개 이상 999개 이하의 정수여야 합니다.' },
        { status: 400 }
      );
    }

    if (
      !Number.isFinite(parsedAmount) ||
      parsedAmount < 0 ||
      !Number.isFinite(parsedOriginal) ||
      parsedOriginal <= 0 ||
      !Number.isFinite(parsedUsedPoints) ||
      parsedUsedPoints < 0
    ) {
      return NextResponse.json(
        { error: '주문 금액 또는 포인트 정보가 올바르지 않습니다.' },
        { status: 400 }
      );
    }

    // 보유 포인트를 차감하는 경우에만 단골 비밀번호 로그인 세션 일치 여부 검증 (신규·비회원 0P 주문은 무마찰 통과)
    if (Math.floor(parsedUsedPoints) > 0) {
      const session = readCustomerSessionFromRequest(request);
      const safeDigits = safePhone.replace(/\D/g, '');
      const sessionDigits = (session?.phone || '').replace(/\D/g, '');
      if (!session || !safeDigits || sessionDigits !== safeDigits) {
        return NextResponse.json(
          { error: '보유 포인트를 사용하려면 단골 비밀번호 본인확인이 필요합니다.' },
          { status: 401 }
        );
      }
    }

    const envStatus = getEnvStatusSummary();
    if (envStatus.tossConnected && (!paymentKey || !orderId) && !allowDirectTest) {
      return NextResponse.json(
        { error: '토스페이먼츠 결제 승인이 필요합니다.' },
        { status: 400 }
      );
    }

    let paymentMethodLabel = '체험 결제 (키 연결 전 테스트)';

    // 토스페이먼츠 paymentKey가 전달된 경우 실결제/테스트결제 서버 승인 검증 수행
    if (paymentKey && orderId && envStatus.tossConnected) {
      const keys = getEffectiveEnvKeys();
      const encryptedSecret = Buffer.from(`${keys.TOSS_SECRET_KEY}:`).toString('base64');

      const tossRes = await fetch('https://api.tosspayments.com/v1/payments/confirm', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${encryptedSecret}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          paymentKey,
          orderId,
          amount: parsedAmount,
        }),
      });

      const tossData = await tossRes.json();
      if (!tossRes.ok) {
        return NextResponse.json(
          { error: tossData?.message || '토스페이먼츠 결제 승인에 실패했습니다.' },
          { status: 400 }
        );
      }
      paymentMethodLabel = `토스페이먼츠 (${tossData.method || '카드'})`;
    }

    const result = await createOrderAndAccumulateCrm({
      customerName: safeName,
      customerPhone: safePhone,
      shippingAddress: safeAddress || '매장 픽업 / 기본 배송지',
      shippingMemo: safeMemo,
      marketingConsent: marketingConsent ?? true,
      productId: safeProductId,
      productName: safeProductName,
      quantity: parsedQty,
      amount: parsedAmount,
      originalAmount: parsedOriginal,
      usedPoints: Math.floor(parsedUsedPoints),
      couponCode: couponCode?.trim().toUpperCase(),
      paymentMethod: paymentMethodLabel,
      paymentKey,
      orderNumber: orderId,
    });

    return NextResponse.json({
      success: true,
      ...result,
      message: '주문이 완료되었으며, 단골 스탬프·포인트 및 CRM 매출 장부가 자동 업데이트되었습니다!',
    });
  } catch (err) {
    console.error('[POST /api/orders]', err);
    return NextResponse.json(
      { error: '주문 처리 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireStoreAdminResponse(request);
    if (!auth.ok) return auth.response;

    const { orderId, status } = (await request.json()) as {
      orderId?: string;
      status?: OrderStatus;
    };
    if (!orderId || !status) {
      return NextResponse.json({ error: '주문 ID와 변경할 상태가 필요합니다.' }, { status: 400 });
    }
    const ok = await updateOrderStatus(orderId, status);
    if (!ok) {
      return NextResponse.json({ error: '주문 내역을 찾을 수 없습니다.' }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: '상태 업데이트 실패' }, { status: 500 });
  }
}

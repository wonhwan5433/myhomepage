import { NextResponse } from 'next/server';
import { SolapiMessageService } from 'solapi';
import {
  getAllDashboardData,
  markCustomersContacted,
  recordCrmLog,
} from '@/lib/data-engine';
import { getEffectiveEnvKeys, getEnvStatusSummary } from '@/lib/env-status';

function personalizeText(template: string, customerName: string): string {
  return template.replace(/#\{name\}|\{\{이름\}\}|#\{회원명\}/g, customerName);
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { customerIds, segmentName, message, channel, couponCode, scheduledAt } = body as {
      customerIds?: string[];
      segmentName?: string;
      message?: string;
      channel?: 'sms' | 'kakao' | 'email' | 'automation';
      couponCode?: string;
      scheduledAt?: string | null;
    };

    if (!message?.trim() || !Array.isArray(customerIds) || customerIds.length === 0) {
      return NextResponse.json(
        { error: '발송 대상 고객을 1명 이상 선택하고 문자 내용을 입력해 주세요.' },
        { status: 400 }
      );
    }

    const { customers } = await getAllDashboardData();
    const targets = customers.filter(
      (c) => customerIds.includes(c.id) && c.marketing_consent && c.phone
    );

    if (targets.length === 0) {
      return NextResponse.json(
        { error: '선택한 고객 중 마케팅 문자 수신에 동의한 유효 연락처가 없습니다.' },
        { status: 400 }
      );
    }

    const envStatus = getEnvStatusSummary();
    const isScheduled = Boolean(scheduledAt?.trim());
    const cleanCoupon = couponCode?.trim().toUpperCase() || undefined;
    const deliveries = targets.map((t) => ({
      id: t.id,
      name: t.name,
      contact: t.phone,
      renderedMessage: personalizeText(message.trim(), t.name),
      couponGranted: !isScheduled && cleanCoupon ? cleanCoupon : null,
    }));

    if (!envStatus.solapiConnected || isScheduled) {
      // 시동키 연결 전 시뮬레이션 모드 또는 예약 발송
      const simConverted = isScheduled ? 0 : Math.max(1, Math.round(targets.length * 0.28));
      const simRevenue = isScheduled ? 0 : simConverted * 29500;

      await recordCrmLog({
        segment_name: segmentName || '선택 고객 발송',
        message: message.trim(),
        recipient_count: targets.length,
        is_simulation: !envStatus.solapiConnected,
        channel: channel || 'sms',
        coupon_code: cleanCoupon,
        scheduled_at: scheduledAt || null,
        converted_count: simConverted,
        attributed_revenue: simRevenue,
      });
      if (!isScheduled) {
        await markCustomersContacted(
          targets.map((t) => t.id),
          cleanCoupon
        );
      }

      return NextResponse.json({
        success: true,
        isSimulation: !envStatus.solapiConnected,
        count: targets.length,
        deliveries,
        message: isScheduled
          ? `📅 [예약 발송 등록 완료] ${scheduledAt}에 ${targets.length}명의 고객에게 발송되도록 예약되었습니다!`
          : `[체험 시뮬레이션 발송 완료] 총 ${targets.length}명의 단골 고객에게 문자 발송이 기록되었습니다! (마지막 단계에서 솔라피 키 3개를 연결하면 실제 휴대폰 문자가 날아갑니다.)`,
      });
    }

    // 실제 솔라피 발송
    const keys = getEffectiveEnvKeys();
    const fromNumber = keys.SOLAPI_SENDER_PHONE.replace(/[^0-9]/g, '');
    const service = new SolapiMessageService(keys.SOLAPI_API_KEY, keys.SOLAPI_API_SECRET);

    const payload = targets.map((t) => ({
      to: t.phone.replace(/[^0-9]/g, ''),
      from: fromNumber,
      text: personalizeText(message.trim(), t.name),
    }));

    await service.send(payload);

    await recordCrmLog({
      segment_name: segmentName || '선택 고객 발송',
      message: message.trim(),
      recipient_count: targets.length,
      is_simulation: false,
      channel: channel || 'sms',
      coupon_code: cleanCoupon,
      scheduled_at: null,
    });
    await markCustomersContacted(
      targets.map((t) => t.id),
      cleanCoupon
    );

    return NextResponse.json({
      success: true,
      isSimulation: false,
      count: targets.length,
      deliveries,
      message: `🎉 총 ${targets.length}명의 고객 휴대폰으로 실제 마케팅 문자 발송이 완료되었습니다!`,
    });
  } catch (err: unknown) {
    console.error('[POST /api/crm/send-sms]', err);
    const errMsg = err instanceof Error ? err.message : '문자 발송 중 오류가 발생했습니다.';
    return NextResponse.json({ error: errMsg }, { status: 500 });
  }
}


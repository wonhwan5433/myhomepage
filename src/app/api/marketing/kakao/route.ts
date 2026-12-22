import { NextResponse } from 'next/server';
import {
  getAllDashboardData,
  markCustomersContacted,
  recordCrmLog,
  sendGdrCampaignFromStore,
} from '@/lib/data-engine';
import { getEffectiveEnvKeys, getEnvStatusSummary } from '@/lib/env-status';
import {
  requireStoreAdminResponse,
  verifyCrmPackServerAccess,
} from '@/lib/store-admin-auth';
import crypto from 'crypto';

function personalizeText(template: string, customerName: string): string {
  return template.replace(/#\{name\}|\{\{이름\}\}|#\{회원명\}/g, customerName);
}

function buildSolapiAuthHeader(apiKey: string, apiSecret: string) {
  const date = new Date().toISOString();
  const salt = crypto.randomBytes(16).toString('hex');
  const signature = crypto
    .createHmac('sha256', apiSecret)
    .update(date + salt)
    .digest('hex');
  return `HMAC-SHA256 apiKey=${apiKey}, date=${date}, salt=${salt}, signature=${signature}`;
}

export async function POST(request: Request) {
  try {
    const auth = await requireStoreAdminResponse(request);
    if (!auth.ok) return auth.response;

    const tierGuard = await verifyCrmPackServerAccess(request, auth.session.storeKey, {
      requireV2: true,
    });
    if (!tierGuard.ok) return tierGuard.response;

    const body = await request.json();
    const {
      customerIds,
      templateId,
      templateName,
      message,
      segmentName,
      channel,
      couponCode,
      scheduledAt,
    } = body as {
      customerIds?: string[];
      templateId?: string;
      templateName?: string;
      message?: string;
      segmentName?: string;
      channel?: 'sms' | 'kakao' | 'email' | 'automation';
      couponCode?: string;
      scheduledAt?: string | null;
    };

    if (!Array.isArray(customerIds) || customerIds.length === 0) {
      return NextResponse.json(
        { error: '카카오톡을 받을 고객을 1명 이상 선택해 주세요.' },
        { status: 400 }
      );
    }

    if (!message?.trim()) {
      return NextResponse.json(
        { error: '발송할 메시지 내용을 입력해 주세요.' },
        { status: 400 }
      );
    }

    const gdrRes = await sendGdrCampaignFromStore({
      channel: 'kakao',
      customerIds,
      segmentName: templateName || segmentName || '알림톡/친구톡',
      message: message.trim(),
    });
    if (!gdrRes.notGdrMode) {
      if (!gdrRes.ok) {
        return NextResponse.json({ error: gdrRes.error || '카카오톡 발송 실패' }, { status: 403 });
      }
      return NextResponse.json({
        success: true,
        isSimulation: gdrRes.isSimulation,
        count: gdrRes.count,
        remainingCredits: gdrRes.remainingCredits,
        message: gdrRes.message,
      });
    }

    const { customers } = await getAllDashboardData();
    const idSet = new Set(customerIds);
    const targets = customers.filter(
      (c) => idSet.has(c.id) && c.marketing_consent && Boolean(c.phone?.trim())
    );

    if (targets.length === 0) {
      return NextResponse.json(
        { error: '마케팅 수신에 동의하고 연락처가 등록된 발송 대상 고객이 없습니다.' },
        { status: 400 }
      );
    }

    const envSummary = getEnvStatusSummary();
    const envKeys = getEffectiveEnvKeys();
    const kakaoPfId = process.env.SOLAPI_KAKAO_PFID?.trim();
    const isScheduled = Boolean(scheduledAt?.trim());
    const cleanCoupon = couponCode?.trim().toUpperCase() || undefined;
    const deliveries = targets.map((c) => ({
      id: c.id,
      name: c.name,
      contact: c.phone,
      renderedMessage: personalizeText(message.trim(), c.name),
      couponGranted: !isScheduled && cleanCoupon ? cleanCoupon : null,
    }));

    // 솔라피 + 카카오 비즈니스 채널 PFID가 모두 연결된 경우 실전 발송
    if (envSummary.solapiConnected && kakaoPfId && !isScheduled) {
      const messages = targets.map((c) => {
        const personalized = personalizeText(message.trim(), c.name);
        const cleanTo = c.phone.replace(/[^0-9]/g, '');
        const cleanFrom = envKeys.SOLAPI_SENDER_PHONE.replace(/[^0-9]/g, '');

        if (templateId === 'custom_message') {
          return {
            to: cleanTo,
            from: cleanFrom,
            text: personalized,
            kakaoOptions: {
              pfId: kakaoPfId,
              disableSms: false,
            },
          };
        }

        return {
          to: cleanTo,
          from: cleanFrom,
          text: personalized,
          kakaoOptions: {
            pfId: kakaoPfId,
            templateId,
            disableSms: false,
          },
        };
      });

      const solapiRes = await fetch(
        'https://api.solapi.com/messages/v4/send-many/detail',
        {
          method: 'POST',
          headers: {
            Authorization: buildSolapiAuthHeader(
              envKeys.SOLAPI_API_KEY,
              envKeys.SOLAPI_API_SECRET
            ),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ messages }),
        }
      );

      if (solapiRes.ok) {
        await recordCrmLog({
          segment_name: `💛 [카카오톡] ${templateName || segmentName || '알림톡/친구톡'}`,
          message: message.trim(),
          recipient_count: targets.length,
          is_simulation: false,
          channel: channel || 'kakao',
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
          message: `총 ${targets.length}명의 고객님께 실제 카카오톡 발송이 완료되었습니다!`,
        });
      }
    }

    // 시뮬레이션 모드 또는 예약 발송 기록
    const simConverted = isScheduled ? 0 : Math.max(1, Math.round(targets.length * 0.35));
    const simRevenue = isScheduled ? 0 : simConverted * 32000;

    await recordCrmLog({
      segment_name: `💛 [카카오톡] ${templateName || segmentName || '알림톡/친구톡'}`,
      message: message.trim(),
      recipient_count: targets.length,
      is_simulation: !envSummary.solapiConnected || !kakaoPfId,
      channel: channel || 'kakao',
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
      isSimulation: true,
      count: targets.length,
      deliveries,
      message: isScheduled
        ? `📅 [카카오톡 예약 완료] ${scheduledAt}에 ${targets.length}명에게 발송되도록 예약되었습니다!`
        : `[체험 시뮬레이션 완료] 총 ${targets.length}명에게 카카오톡(${
            templateId === 'custom_message' ? '친구톡' : '알림톡'
          }) 발송이 기록되었습니다! (솔라피 카카오 채널 연동 후 실제 카톡으로 발송됩니다.)`,
    });
  } catch (err) {
    console.error('[POST /api/marketing/kakao]', err);
    return NextResponse.json(
      { error: '카카오톡 발송 처리 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}


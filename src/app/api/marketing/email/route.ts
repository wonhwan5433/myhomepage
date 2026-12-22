import { NextResponse } from 'next/server';
import {
  getAllDashboardData,
  getStoreConfig,
  markCustomersContacted,
  recordCrmLog,
  sendGdrCampaignFromStore,
} from '@/lib/data-engine';
import { getEffectiveEnvKeys } from '@/lib/env-status';
import {
  requireStoreAdminResponse,
  verifyCrmPackServerAccess,
} from '@/lib/store-admin-auth';

function personalizeText(template: string, customerName: string): string {
  return template.replace(/#\{name\}|\{\{이름\}\}|#\{회원명\}/g, customerName);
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
    const { customerIds, subject, message, segmentName, channel, couponCode, scheduledAt } = body as {
      customerIds?: string[];
      subject?: string;
      message?: string;
      segmentName?: string;
      channel?: 'sms' | 'kakao' | 'email' | 'automation';
      couponCode?: string;
      scheduledAt?: string | null;
    };

    if (!Array.isArray(customerIds) || customerIds.length === 0) {
      return NextResponse.json(
        { error: '이메일을 받을 고객을 1명 이상 선택해 주세요.' },
        { status: 400 }
      );
    }

    if (!subject?.trim() || !message?.trim()) {
      return NextResponse.json(
        { error: '이메일 제목과 내용을 모두 입력해 주세요.' },
        { status: 400 }
      );
    }

    const gdrRes = await sendGdrCampaignFromStore({
      channel: 'email',
      customerIds,
      segmentName: segmentName || '선택 고객',
      subject: subject.trim(),
      message: message.trim(),
    });
    if (!gdrRes.notGdrMode) {
      if (!gdrRes.ok) {
        return NextResponse.json({ error: gdrRes.error || '이메일 발송 실패' }, { status: 403 });
      }
      return NextResponse.json({
        success: true,
        isSimulation: gdrRes.isSimulation,
        count: gdrRes.count,
        remainingCredits: gdrRes.remainingCredits,
        message: gdrRes.message,
      });
    }

    const [{ customers }, storeConfig] = await Promise.all([
      getAllDashboardData(),
      getStoreConfig(),
    ]);

    const idSet = new Set(customerIds);
    const targets = customers.filter(
      (c) =>
        idSet.has(c.id) &&
        c.marketing_consent &&
        Boolean(c.email && c.email.includes('@'))
    );

    if (targets.length === 0) {
      return NextResponse.json(
        {
          error:
            '발송 가능한 대상이 없습니다. (마케팅 수신동의 및 이메일 주소가 등록된 고객만 발송됩니다.)',
        },
        { status: 400 }
      );
    }

    const effectiveEnv = getEffectiveEnvKeys();
    const resendKey =
      effectiveEnv.RESEND_API_KEY?.trim() || process.env.RESEND_API_KEY?.trim();
    const senderEmail =
      effectiveEnv.RESEND_FROM_EMAIL?.trim() ||
      process.env.RESEND_FROM_EMAIL?.trim() ||
      'onboarding@resend.dev';

    const isScheduled = Boolean(scheduledAt?.trim());
    const cleanCoupon = couponCode?.trim().toUpperCase() || undefined;
    const deliveries = targets.map((t) => ({
      id: t.id,
      name: t.name,
      contact: t.email,
      renderedSubject: personalizeText(subject.trim(), t.name),
      renderedMessage: personalizeText(message.trim(), t.name),
      couponGranted: !isScheduled && cleanCoupon ? cleanCoupon : null,
    }));

    // Resend API 키가 연결된 경우 실제 이메일 발송
    if (resendKey && !isScheduled) {
      let sentCount = 0;
      for (const customer of targets) {
        const personalizedSubject = personalizeText(subject.trim(), customer.name);
        const personalizedBody = personalizeText(message.trim(), customer.name).replace(
          /\n/g,
          '<br/>'
        );

        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: `${storeConfig.brand.name} <${senderEmail}>`,
            to: [customer.email],
            subject: personalizedSubject,
            html: `<div style="font-family:Pretendard,sans-serif;line-height:1.7;color:#1e293b;max-width:600px;margin:0 auto;padding:24px;">
              ${personalizedBody}
              <hr style="margin-top:32px;border:0;border-top:1px solid #e2e8f0;"/>
              <p style="font-size:12px;color:#94a3b8;">본 메일은 ${storeConfig.brand.name} 마케팅 수신동의 고객님께 발송되었습니다.</p>
            </div>`,
          }),
        });
        if (res.ok) sentCount += 1;
      }

      const plainPreview = message.replace(/<[^>]+>/g, '').slice(0, 80);
      await recordCrmLog({
        segment_name: `✉️ [이메일] ${segmentName || '선택 고객'}`,
        message: `[${subject.trim()}] ${plainPreview}`,
        recipient_count: sentCount,
        is_simulation: false,
        channel: channel || 'email',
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
        count: sentCount,
        deliveries,
        message: `총 ${sentCount}명의 고객님께 실제 이메일 발송이 완료되었습니다!`,
      });
    }

    // API 키 연결 전 시뮬레이션 모드 또는 예약 발송 기록
    const simConverted = isScheduled ? 0 : Math.max(1, Math.round(targets.length * 0.18));
    const simRevenue = isScheduled ? 0 : simConverted * 26500;
    const plainPreview = message.replace(/<[^>]+>/g, '').slice(0, 80);
    await recordCrmLog({
      segment_name: `✉️ [이메일] ${segmentName || '선택 고객'}`,
      message: `[${subject.trim()}] ${plainPreview}`,
      recipient_count: targets.length,
      is_simulation: !resendKey,
      channel: channel || 'email',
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
        ? `📅 [이메일 예약 완료] ${scheduledAt}에 ${targets.length}명의 고객에게 발송되도록 예약되었습니다!`
        : `[체험 시뮬레이션 완료] 수신동의 이메일 보유 고객 ${targets.length}명에게 이메일 발송이 기록되었습니다! (.env.local에 RESEND_API_KEY 연결 시 실제 메일이 즉시 발송됩니다.)`,
    });
  } catch (err) {
    console.error('[POST /api/marketing/email]', err);
    return NextResponse.json(
      { error: '이메일 발송 처리 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}


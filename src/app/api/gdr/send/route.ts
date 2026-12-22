import { NextResponse } from 'next/server';
import { sendGdrCampaignFromStore } from '@/lib/data-engine';
import {
  requireStoreAdminResponse,
  verifyCrmPackServerAccess,
} from '@/lib/store-admin-auth';

export async function POST(request: Request) {
  try {
    const auth = await requireStoreAdminResponse(request);
    if (!auth.ok) return auth.response;

    const body = await request.json();
    const tierGuard = await verifyCrmPackServerAccess(request, auth.session.storeKey, {
      requireV2: body.channel === 'kakao' || body.channel === 'email',
    });
    if (!tierGuard.ok) return tierGuard.response;

    const res = await sendGdrCampaignFromStore({
      channel: body.channel || 'sms',
      customerIds: body.customerIds || [],
      segmentName: body.segmentName || '단골 발송',
      subject: body.subject,
      message: body.message || '',
    });

    if (res.notGdrMode) {
      return NextResponse.json({ notGdrMode: true });
    }

    if (!res.ok) {
      return NextResponse.json({ error: res.error || '발송 실패' }, { status: 403 });
    }

    return NextResponse.json({
      success: true,
      isSimulation: res.isSimulation,
      count: res.count,
      remainingCredits: res.remainingCredits,
      message: res.message,
    });
  } catch (err) {
    console.error('[POST /api/gdr/send]', err);
    return NextResponse.json({ error: '본진 발송 중 오류가 발생했습니다.' }, { status: 500 });
  }
}

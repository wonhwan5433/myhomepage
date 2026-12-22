import { NextResponse } from 'next/server';
import { getStatsReport, recordStoreAnalyticsEvent } from '@/lib/data-engine';
import { requireStoreAdminResponse } from '@/lib/store-admin-auth';

export async function GET(request: Request) {
  const auth = await requireStoreAdminResponse(request);
  if (!auth.ok) return auth.response;

  const report = await getStatsReport();
  return NextResponse.json(report);
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { eventType, deviceType, productId } = body as {
      eventType?: 'visit' | 'product_click';
      deviceType?: 'mobile' | 'desktop';
      productId?: string;
    };
    if (eventType) {
      await recordStoreAnalyticsEvent({ eventType, deviceType, productId });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}


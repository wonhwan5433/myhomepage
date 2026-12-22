import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/data-engine';
import { requireStoreAdminResponse } from '@/lib/store-admin-auth';
import defaultMockCrm from '@/data/mock-crm-data.json';
import {
  BoardPostItem,
  CrmLogRecord,
  CustomerProfile,
  DailyVisitMetric,
  OrderRecord,
  PopupItem,
} from '@/types/store';

interface MockSeedPayload {
  customers?: CustomerProfile[];
  orders?: OrderRecord[];
  popups?: PopupItem[];
  boardPosts?: BoardPostItem[];
  crmLogs?: CrmLogRecord[];
  dailyMetrics?: DailyVisitMetric[];
}

export async function POST(request: Request) {
  try {
    const auth = await requireStoreAdminResponse(request);
    if (!auth.ok) return auth.response;

    const supabase = getSupabaseAdmin();
    const mock = defaultMockCrm as unknown as MockSeedPayload;

    if (!supabase) {
      return NextResponse.json({
        ok: true,
        message: '로컬 체험 DB 모드에서 가상 데이터가 이미 활성화되어 있습니다.',
      });
    }

    const results: Record<string, { inserted: number; error?: string }> = {};

    const seedTable = async (
      key: string,
      table: string,
      rows: unknown[] | undefined,
      conflictColumn: string
    ) => {
      if (!Array.isArray(rows) || rows.length === 0) return;
      const { data, error } = await supabase
        .from(table)
        .upsert(rows, { onConflict: conflictColumn })
        .select(conflictColumn);
      results[key] = {
        inserted: data?.length || 0,
        error: error?.message,
      };
    };

    await seedTable('customers', 'profiles', mock.customers, 'id');
    await seedTable('orders', 'orders', mock.orders, 'id');
    await seedTable('popups', 'popups', mock.popups, 'id');
    await seedTable('boardPosts', 'board_posts', mock.boardPosts, 'id');
    await seedTable('crmLogs', 'crm_logs', mock.crmLogs, 'id');

    if (Array.isArray(mock.dailyMetrics) && mock.dailyMetrics.length > 0) {
      const dbDaily = mock.dailyMetrics.map((m) => ({
        date: m.date,
        visitors: m.visitors,
        page_views: m.pageViews,
        mobile: m.mobile,
        desktop: m.desktop,
      }));
      await seedTable('dailyMetrics', 'daily_metrics', dbDaily, 'date');
    }

    return NextResponse.json({
      ok: true,
      message: '수업 및 시연용 가상 데이터가 Supabase DB에 성공적으로 저장되었습니다.',
      results,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : '가상 데이터 생성 중 오류 발생';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

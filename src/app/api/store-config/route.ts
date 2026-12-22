import { NextResponse } from 'next/server';
import { getStoreConfig, saveStoreConfig } from '@/lib/data-engine';
import { requireStoreAdminResponse } from '@/lib/store-admin-auth';
import { StoreConfig } from '@/types/store';

export async function GET() {
  const config = await getStoreConfig();
  return NextResponse.json({ config });
}

export async function POST(request: Request) {
  try {
    const auth = await requireStoreAdminResponse(request);
    if (!auth.ok) return auth.response;

    const body = (await request.json()) as { config?: StoreConfig };
    if (!body?.config || !body.config.brand || !Array.isArray(body.config.products)) {
      return NextResponse.json({ error: '유효하지 않은 가게 설정 데이터입니다.' }, { status: 400 });
    }

    const result = await saveStoreConfig(body.config);
    return NextResponse.json({
      success: true,
      ...result,
      message: '내 가게 설정이 코드 파일(store-config.json)에 영구 저장되었습니다!',
    });
  } catch (err) {
    console.error('[POST /api/store-config]', err);
    return NextResponse.json({ error: '설정 저장 중 오류가 발생했습니다.' }, { status: 500 });
  }
}

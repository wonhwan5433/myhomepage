import { NextResponse } from 'next/server';
import {
  getPopups,
  createPopup,
  updatePopup,
  deletePopup,
} from '@/lib/data-engine';
import { requireStoreAdminResponse } from '@/lib/store-admin-auth';
import { PopupTheme } from '@/types/store';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const onlyActive = searchParams.get('active') === '1';
  if (!onlyActive) {
    const auth = await requireStoreAdminResponse(request);
    if (!auth.ok) return auth.response;
  }
  const popups = await getPopups(onlyActive);
  return NextResponse.json({ popups });
}

export async function POST(request: Request) {
  try {
    const auth = await requireStoreAdminResponse(request);
    if (!auth.ok) return auth.response;

    const body = await request.json();
    const { badge, title, content, image_url, button_text, link_url, theme, is_active } =
      body as {
        badge?: string;
        title?: string;
        content?: string;
        image_url?: string;
        button_text?: string;
        link_url?: string;
        theme?: PopupTheme;
        is_active?: boolean;
      };

    if (!title?.trim()) {
      return NextResponse.json({ error: '팝업 제목을 입력해 주세요.' }, { status: 400 });
    }

    const popup = await createPopup({
      badge: badge?.trim() || '공지·혜택',
      title: title.trim(),
      content: content?.trim() || '',
      image_url: image_url?.trim() || '',
      button_text: button_text?.trim() || '자세히 보기',
      link_url: link_url?.trim() || '#products',
      theme: theme || 'light',
      is_active: is_active ?? true,
    });

    return NextResponse.json({ success: true, popup });
  } catch (err) {
    console.error('[POST /api/popups]', err);
    return NextResponse.json({ error: '팝업 생성 중 오류가 발생했습니다.' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireStoreAdminResponse(request);
    if (!auth.ok) return auth.response;

    const body = await request.json();
    const { id, ...patch } = body as { id?: string } & Record<string, unknown>;
    if (!id) {
      return NextResponse.json({ error: '팝업 ID가 필요합니다.' }, { status: 400 });
    }
    const updated = await updatePopup(id, patch);
    if (!updated) {
      return NextResponse.json({ error: '해당 팝업을 찾을 수 없습니다.' }, { status: 404 });
    }
    return NextResponse.json({ success: true, popup: updated });
  } catch {
    return NextResponse.json({ error: '팝업 수정 중 오류가 발생했습니다.' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireStoreAdminResponse(request);
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: '삭제할 팝업 ID가 필요합니다.' }, { status: 400 });
    }
    const ok = await deletePopup(id);
    return NextResponse.json({ success: ok });
  } catch {
    return NextResponse.json({ error: '팝업 삭제 중 오류가 발생했습니다.' }, { status: 500 });
  }
}


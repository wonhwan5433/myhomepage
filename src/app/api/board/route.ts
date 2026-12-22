import { NextResponse } from 'next/server';
import {
  getBoardPosts,
  createBoardPost,
  updateBoardPost,
  deleteBoardPost,
} from '@/lib/data-engine';
import { readCustomerSessionFromRequest } from '@/lib/customer-auth';
import { verifyStoreAdminRequest } from '@/lib/store-admin-auth';
import { BoardCommentItem, BoardPostType } from '@/types/store';

const CONSUMER_FORBIDDEN_PATCH_KEYS = new Set([
  'reply_content',
  'replied_at',
  'is_pinned',
  'title',
  'content',
  'author_name',
  'author_phone',
  'type',
  'deleteCommentId',
  'likes',
  'comments',
  'image_url',
  'rating',
  'product_name',
]);

export async function GET(request: Request) {
  const [auth, posts] = await Promise.all([
    verifyStoreAdminRequest(request),
    getBoardPosts(),
  ]);

  if (!auth.authenticated) {
    const sanitizedPosts = posts.map((post) => ({
      ...post,
      author_phone: '',
    }));
    return NextResponse.json({ posts: sanitizedPosts });
  }

  return NextResponse.json({ posts });
}

export async function POST(request: Request) {
  try {
    const auth = await verifyStoreAdminRequest(request);
    const body = await request.json();
    const {
      type,
      title,
      content,
      author_name,
      author_phone,
      is_pinned,
      image_url,
      rating,
      product_name,
      likes,
      comments,
    } = body as {
      type?: BoardPostType;
      title?: string;
      content?: string;
      author_name?: string;
      author_phone?: string;
      is_pinned?: boolean;
      image_url?: string;
      rating?: number;
      product_name?: string;
      likes?: number;
      comments?: BoardCommentItem[];
    };

    if (!title?.trim() || !content?.trim()) {
      return NextResponse.json({ error: '제목과 내용을 모두 입력해 주세요.' }, { status: 400 });
    }

    const requestedType: BoardPostType = type || 'inquiry';

    if (!auth.authenticated && requestedType === 'notice') {
      return NextResponse.json(
        { error: '공지사항 등록은 스토어 관리자(사용자)만 가능합니다.' },
        { status: 403 }
      );
    }

    let safePinned = Boolean(is_pinned);
    let safeLikes = typeof likes === 'number' ? likes : 0;
    let safeComments = Array.isArray(comments) ? comments : [];

    if (!auth.authenticated) {
      safePinned = false;
      safeLikes = typeof likes === 'number' ? Math.max(0, Math.min(Math.floor(likes), 1000)) : 0;
      safeComments = Array.isArray(comments)
        ? comments
            .slice(0, 1)
            .map((c) => ({
              id: String(c?.id || `cmt-${Date.now()}`).slice(0, 64),
              author_name: String(c?.author_name || '단골고객').trim().slice(0, 40) || '단골고객',
              content: String(c?.content || '').trim().slice(0, 1000),
              is_admin: false,
              created_at: new Date().toISOString(),
            }))
            .filter((c) => c.content.length > 0)
        : [];
    }

    const post = await createBoardPost({
      type: requestedType,
      title: title.trim(),
      content: content.trim(),
      author_name: author_name?.trim() || (requestedType === 'notice' ? '스토어 관리자' : '단골고객'),
      author_phone: author_phone?.trim() || '',
      is_pinned: safePinned,
      image_url: image_url?.trim() || '',
      rating: typeof rating === 'number' ? Math.min(5, Math.max(1, Math.round(rating))) : 5,
      product_name: product_name?.trim() || '',
      likes: safeLikes,
      comments: safeComments,
    });

    return NextResponse.json({ success: true, post });
  } catch (err) {
    console.error('[POST /api/board]', err);
    return NextResponse.json({ error: '게시글 등록 중 오류가 발생했습니다.' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await verifyStoreAdminRequest(request);
    const body = await request.json();
    const { id, ...patch } = body as { id?: string } & Record<string, unknown>;
    if (!id) {
      return NextResponse.json({ error: '게시글 ID가 필요합니다.' }, { status: 400 });
    }

    if (!auth.authenticated) {
      const keys = Object.keys(patch);
      if (keys.some((k) => CONSUMER_FORBIDDEN_PATCH_KEYS.has(k))) {
        return NextResponse.json(
          { error: '공식 답변, 상단 고정, 게시글 수정 및 댓글 삭제는 스토어 관리자만 가능합니다.' },
          { status: 403 }
        );
      }

      const rawComment = patch.newComment as
        | { author_name?: string; content?: string; is_admin?: boolean }
        | undefined;
      if (rawComment?.is_admin === true) {
        return NextResponse.json(
          { error: '관리자 공식 댓글 작성 권한이 없습니다.' },
          { status: 403 }
        );
      }

      const safePatch: {
        incrementLikes?: boolean;
        views?: number;
        newComment?: { author_name: string; content: string; is_admin?: boolean };
      } = {};

      if (patch.incrementLikes === true) {
        safePatch.incrementLikes = true;
      }
      if (typeof patch.views === 'number') {
        const posts = await getBoardPosts();
        const existing = posts.find((p) => p.id === id);
        safePatch.views = Number(existing?.views || 0) + 1;
      }
      if (rawComment && typeof rawComment.content === 'string' && rawComment.content.trim()) {
        safePatch.newComment = {
          author_name: String(rawComment.author_name || '단골고객').trim().slice(0, 40) || '단골고객',
          content: rawComment.content.trim().slice(0, 1000),
          is_admin: false,
        };
      }

      if (
        !safePatch.incrementLikes &&
        safePatch.views === undefined &&
        !safePatch.newComment
      ) {
        return NextResponse.json(
          { error: '허용되지 않은 게시글 변경 요청입니다.' },
          { status: 403 }
        );
      }

      const updated = await updateBoardPost(id, safePatch);
      if (!updated) {
        return NextResponse.json({ error: '게시글을 찾을 수 없습니다.' }, { status: 404 });
      }
      return NextResponse.json({
        success: true,
        post: { ...updated, author_phone: '' },
      });
    }

    const updated = await updateBoardPost(id, patch);
    if (!updated) {
      return NextResponse.json({ error: '게시글을 찾을 수 없습니다.' }, { status: 404 });
    }
    return NextResponse.json({ success: true, post: updated });
  } catch {
    return NextResponse.json({ error: '게시글 수정 중 오류가 발생했습니다.' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await verifyStoreAdminRequest(request);
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: '삭제할 게시글 ID가 필요합니다.' }, { status: 400 });
    }

    if (!auth.authenticated) {
      const custSession = readCustomerSessionFromRequest(request);
      if (!custSession) {
        return NextResponse.json(
          { error: '게시글 삭제는 스토어 관리자 또는 작성자 본인 로그인 시에만 가능합니다.' },
          { status: 403 }
        );
      }

      const posts = await getBoardPosts();
      const target = posts.find((p) => p.id === id);
      if (!target) {
        return NextResponse.json({ error: '게시글을 찾을 수 없습니다.' }, { status: 404 });
      }
      const sessionDigits = (custSession.phone || '').replace(/\D/g, '');
      const authorDigits = (target.author_phone || '').replace(/\D/g, '');
      if (
        target.type === 'notice' ||
        sessionDigits.length < 10 ||
        authorDigits !== sessionDigits
      ) {
        return NextResponse.json(
          { error: '공지사항 및 타인의 게시글 삭제는 스토어 관리자만 가능합니다.' },
          { status: 403 }
        );
      }
    }

    const ok = await deleteBoardPost(id);
    return NextResponse.json({ success: ok });
  } catch {
    return NextResponse.json({ error: '게시글 삭제 실패' }, { status: 500 });
  }
}

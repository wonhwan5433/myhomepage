'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Plus,
  Pin,
  Trash2,
  MessageSquareReply,
  ExternalLink,
  CheckCircle2,
  Clock,
  X,
  Search,
  MessageCircle,
  Send,
  SlidersHorizontal,
} from 'lucide-react';
import { BoardCommentItem, BoardPostItem, BoardPostType, StoreConfig } from '@/types/store';

type AdminBoardTab = 'all' | 'comments' | 'free' | 'review' | 'notice' | 'inquiry';

interface FlattenedCommentRow {
  post: BoardPostItem;
  comment: BoardCommentItem;
}

const POST_TYPE_BADGE: Record<BoardPostType, { label: string; className: string }> = {
  notice: { label: '📢 공지', className: 'bg-slate-900 text-white' },
  free: { label: '🗣️ 자유글', className: 'bg-indigo-100 text-indigo-800' },
  review: { label: '📸 포토리뷰', className: 'bg-rose-100 text-rose-800' },
  inquiry: { label: '💬 1:1 문의', className: 'bg-amber-100 text-amber-800' },
};

export default function AdminBoardPage() {
  const [posts, setPosts] = useState<BoardPostItem[]>([]);
  const [storeConfig, setStoreConfig] = useState<StoreConfig | null>(null);
  const [channelSaveState, setChannelSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<AdminBoardTab>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // 새 공지 / 자유글 작성 모달
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createType, setCreateType] = useState<'notice' | 'free'>('notice');
  const [createTitle, setCreateTitle] = useState('');
  const [createContent, setCreateContent] = useState('');
  const [createPinned, setCreatePinned] = useState(false);

  // 사장님 공식 답변 작성 드래프트
  const [replyOpenId, setReplyOpenId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');

  // 사장님 댓글 달기 드래프트 (게시글 ID별)
  const [commentDraftMap, setCommentDraftMap] = useState<Record<string, string>>({});
  const [commentBusyId, setCommentBusyId] = useState<string | null>(null);

  const loadPosts = async () => {
    const res = await fetch('/api/board');
    const data = await res.json();
    setPosts(data.posts || []);
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch('/api/board').then((r) => r.json()),
      fetch('/api/store-config')
        .then((r) => r.json())
        .catch(() => ({})),
    ])
      .then(([boardData, configData]) => {
        if (!active) return;
        setPosts(boardData?.posts || []);
        if (configData?.config) {
          setStoreConfig(configData.config as StoreConfig);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const currentPhotoReviews = storeConfig?.sections.photoReviews ?? {
    enabled: true,
    title: '단골 고객님들의 실시간 포토 리뷰',
    subtitle: '직접 받아보신 실물 인증샷과 솔직한 후기를 확인하세요.',
    items: [],
  };

  const currentCommunity = storeConfig?.sections.community ?? {
    enabled: true,
    title: '단골 커뮤니티 · 공지·문의 게시판',
    subtitle: '단골 고객님들의 자유로운 소통과 매장 공지사항, 1:1 문의를 한곳에서 나누세요.',
    enableFreeBoard: true,
    enableNotice: true,
    enableQna: true,
  };

  const handleToggleChannel = async (
    channel: 'photoReviews' | 'enableFreeBoard' | 'enableNotice' | 'enableQna'
  ) => {
    if (!storeConfig) return;

    let nextPhotoReviews = currentPhotoReviews;
    let nextCommunity = currentCommunity;

    if (channel === 'photoReviews') {
      nextPhotoReviews = {
        ...currentPhotoReviews,
        enabled: !currentPhotoReviews.enabled,
      };
    } else {
      const toggled = {
        ...currentCommunity,
        [channel]: !currentCommunity[channel],
      };
      nextCommunity = {
        ...toggled,
        enabled: toggled.enableFreeBoard || toggled.enableNotice || toggled.enableQna,
      };
    }

    const nextConfig: StoreConfig = {
      ...storeConfig,
      sections: {
        ...storeConfig.sections,
        photoReviews: nextPhotoReviews,
        community: nextCommunity,
      },
    };

    setStoreConfig(nextConfig);
    setChannelSaveState('saving');

    try {
      const res = await fetch('/api/store-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config: nextConfig }),
      });
      setChannelSaveState(res.ok ? 'saved' : 'error');
    } catch {
      setChannelSaveState('error');
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch('/api/board', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: createType,
        title: createTitle,
        content: createContent,
        author_name: '스토어 관리자',
        is_pinned: createPinned,
      }),
    });
    setCreateTitle('');
    setCreateContent('');
    setCreatePinned(false);
    setCreateModalOpen(false);
    await loadPosts();
  };

  const handleTogglePin = async (post: BoardPostItem) => {
    await fetch('/api/board', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: post.id, is_pinned: !post.is_pinned }),
    });
    await loadPosts();
  };

  const handleSaveReply = async (postId: string) => {
    await fetch('/api/board', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: postId, reply_content: replyDraft.trim() || null }),
    });
    setReplyOpenId(null);
    setReplyDraft('');
    await loadPosts();
  };

  const handleAddAdminComment = async (postId: string, e: React.FormEvent) => {
    e.preventDefault();
    const content = (commentDraftMap[postId] || '').trim();
    if (!content) return;

    setCommentBusyId(postId);
    try {
      const res = await fetch('/api/board', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: postId,
          newComment: {
            author_name: '스토어 관리자',
            content,
            is_admin: true,
          },
        }),
      });
      if (res.ok) {
        setCommentDraftMap((prev) => ({ ...prev, [postId]: '' }));
        await loadPosts();
      }
    } finally {
      setCommentBusyId(null);
    }
  };

  const handleDeleteComment = async (postId: string, commentId: string) => {
    await fetch('/api/board', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: postId, deleteCommentId: commentId }),
    });
    await loadPosts();
  };

  const handleDeletePost = async (postId: string) => {
    await fetch(`/api/board?id=${encodeURIComponent(postId)}`, { method: 'DELETE' });
    await loadPosts();
  };

  const q = searchQuery.trim().toLowerCase();

  const totalCommentCount = useMemo(
    () => posts.reduce((acc, p) => acc + (p.comments?.length || 0), 0),
    [posts]
  );

  const pendingInquiryCount = useMemo(
    () => posts.filter((p) => p.type === 'inquiry' && !p.reply_content).length,
    [posts]
  );

  const flattenedComments: FlattenedCommentRow[] = useMemo(() => {
    const rows: FlattenedCommentRow[] = [];
    for (const post of posts) {
      for (const comment of post.comments || []) {
        if (q) {
          const hit =
            comment.content.toLowerCase().includes(q) ||
            comment.author_name.toLowerCase().includes(q) ||
            post.title.toLowerCase().includes(q) ||
            post.author_name.toLowerCase().includes(q);
          if (!hit) continue;
        }
        rows.push({ post, comment });
      }
    }
    return rows.sort(
      (a, b) =>
        new Date(b.comment.created_at).getTime() - new Date(a.comment.created_at).getTime()
    );
  }, [posts, q]);

  const filteredPosts = useMemo(() => {
    return posts.filter((p) => {
      if (tab !== 'all' && tab !== 'comments' && p.type !== tab) return false;
      if (!q) return true;
      const inPost =
        p.title.toLowerCase().includes(q) ||
        p.content.toLowerCase().includes(q) ||
        p.author_name.toLowerCase().includes(q) ||
        (p.product_name || '').toLowerCase().includes(q);
      const inComments = (p.comments || []).some(
        (c) => c.content.toLowerCase().includes(q) || c.author_name.toLowerCase().includes(q)
      );
      return inPost || inComments;
    });
  }, [posts, tab, q]);

  const renderAdminCommentForm = (postId: string, placeholder = '관리자 댓글을 바로 남겨보세요...') => (
    <form
      onSubmit={(e) => handleAddAdminComment(postId, e)}
      className="flex flex-col gap-2 sm:flex-row"
    >
      <input
        type="text"
        value={commentDraftMap[postId] || ''}
        onChange={(e) =>
          setCommentDraftMap((prev) => ({
            ...prev,
            [postId]: e.target.value,
          }))
        }
        placeholder={placeholder}
        className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
      />
      <button
        type="submit"
        disabled={commentBusyId === postId || !(commentDraftMap[postId] || '').trim()}
        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-extrabold text-white transition hover:bg-slate-800 disabled:opacity-40"
      >
        <Send className="h-3 w-3" />
        <span>{commentBusyId === postId ? '등록 중...' : '관리자 댓글 달기'}</span>
      </button>
    </form>
  );

  if (loading) {
    return (
      <div className="p-8 text-sm font-semibold text-slate-500">
        커뮤니티 · 댓글 데이터를 불러오는 중...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* 상단 헤더 */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-600">
            COMMUNITY & COMMENT CONTROL CENTER
          </span>
          <h1 className="mt-0.5 text-2xl font-black text-slate-900">
            커뮤니티 · 포토리뷰 · 댓글 통합 관리
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            쇼핑몰 자유게시판·포토리뷰·공지·문의글의 모든 댓글을 확인하고, 관리자 댓글 답글·삭제·채널 ON/OFF를 한곳에서 관리합니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/#board"
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50"
          >
            <span>쇼핑몰 커뮤니티 보기</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>

          <button
            type="button"
            onClick={() => setCreateModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-slate-800"
          >
            <Plus className="h-4 w-4 text-emerald-400" /> 새 공지 · 커뮤니티 글 올리기
          </button>
        </div>
      </div>

      {/* 채널 ON/OFF 제어 바 */}
      {storeConfig && (
        <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-indigo-600" />
              <span className="text-sm font-extrabold text-slate-900">
                커뮤니티 · 포토리뷰 노출 스위치
              </span>
              <span className="text-xs text-slate-400">
                켜고 끄는 즉시 쇼핑몰 메인 화면에 반영됩니다.
              </span>
            </div>

            {channelSaveState === 'saving' && (
              <span className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-bold text-slate-600">
                저장 중...
              </span>
            )}
            {channelSaveState === 'saved' && (
              <span className="rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-bold text-emerald-800">
                ✅ 저장됨 · 쇼핑몰 즉시 반영
              </span>
            )}
            {channelSaveState === 'error' && (
              <span className="rounded-full bg-rose-100 px-3 py-1 text-[11px] font-bold text-rose-700">
                ⚠️ 저장 실패 (체험 모드에서는 브라우저 새로고침 시 초기화될 수 있음)
              </span>
            )}
          </div>

          <div className="mt-3.5 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            {[
              {
                key: 'photoReviews' as const,
                label: '📸 포토리뷰 갤러리',
                checked: currentPhotoReviews.enabled,
              },
              {
                key: 'enableFreeBoard' as const,
                label: '🗣️ 단골 자유게시판',
                checked: currentCommunity.enabled && currentCommunity.enableFreeBoard,
              },
              {
                key: 'enableNotice' as const,
                label: '📢 매장 공지사항',
                checked: currentCommunity.enabled && currentCommunity.enableNotice,
              },
              {
                key: 'enableQna' as const,
                label: '💬 1:1 고객 문의',
                checked: currentCommunity.enabled && currentCommunity.enableQna,
              },
            ].map((ch) => (
              <label
                key={ch.key}
                className={`flex cursor-pointer items-center justify-between rounded-2xl border px-4 py-3 text-xs font-extrabold transition ${
                  ch.checked
                    ? 'border-emerald-200 bg-emerald-50/50 text-slate-900'
                    : 'border-slate-200 bg-slate-50 text-slate-400'
                }`}
              >
                <span>{ch.label}</span>
                <input
                  type="checkbox"
                  checked={ch.checked}
                  onChange={() => handleToggleChannel(ch.key)}
                  className="h-4 w-4 accent-emerald-600"
                />
              </label>
            ))}
          </div>
        </div>
      )}

      {/* 검색바 + 6종 필터 탭 */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'all', label: `전체 게시글 (${posts.length})` },
            { id: 'comments', label: `💬 전체 댓글 관리 (${totalCommentCount})` },
            {
              id: 'free',
              label: `🗣️ 자유게시판 (${posts.filter((p) => p.type === 'free').length})`,
            },
            {
              id: 'review',
              label: `📸 포토리뷰 (${posts.filter((p) => p.type === 'review').length})`,
            },
            {
              id: 'notice',
              label: `📢 매장 공지사항 (${posts.filter((p) => p.type === 'notice').length})`,
            },
            {
              id: 'inquiry',
              label: `💬 1:1 문의 (${posts.filter((p) => p.type === 'inquiry').length}) · 미답변 ${pendingInquiryCount}건`,
            },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as AdminBoardTab)}
              className={`rounded-xl px-3.5 py-2.5 text-xs font-extrabold transition ${
                tab === t.id
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="작성자, 제목, 댓글 내용 검색"
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-4 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
          />
        </div>
      </div>

      {/* 전용 전체 댓글 관리 탭 뷰 */}
      {tab === 'comments' ? (
        <div className="space-y-3">
          {flattenedComments.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-200 bg-white py-14 text-center text-sm text-slate-400">
              조건에 맞는 댓글이 없습니다.
            </div>
          ) : (
            flattenedComments.map(({ post, comment }) => {
              const typeMeta = POST_TYPE_BADGE[post.type] || POST_TYPE_BADGE.free;
              const isOwner =
                Boolean(comment.is_admin) ||
                comment.author_name.includes('스토어 관리자') ||
                comment.author_name.includes('사장님');

              return (
                <div
                  key={`${post.id}-${comment.id}`}
                  className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold ${typeMeta.className}`}
                        >
                          {typeMeta.label}
                        </span>
                        <span className="truncate text-xs font-bold text-slate-500">
                          원글: {post.title}
                        </span>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <strong className="text-sm font-extrabold text-slate-900">
                          {comment.author_name}
                        </strong>
                        {isOwner && (
                          <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                            👑 스토어 관리자
                          </span>
                        )}
                        <span className="text-[11px] text-slate-400">
                          {new Date(comment.created_at).toLocaleString('ko-KR')}
                        </span>
                      </div>

                      <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                        {comment.content}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDeleteComment(post.id, comment.id)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> 댓글 삭제
                    </button>
                  </div>

                  <div className="mt-3.5 rounded-2xl bg-slate-50 p-3">
                    {renderAdminCommentForm(
                      post.id,
                      `'${post.title}' 글에 관리자 댓글 바로 달기...`
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        /* 게시글 카드 리스트 */
        <div className="space-y-4">
          {filteredPosts.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-200 bg-white py-14 text-center text-sm text-slate-400">
              조건에 맞는 게시글이 없습니다.
            </div>
          ) : (
            filteredPosts.map((post) => {
              const isNotice = post.type === 'notice';
              const canPin = isNotice || post.type === 'free';
              const isReplying = replyOpenId === post.id;
              const comments = post.comments || [];

              return (
                <div
                  key={post.id}
                  className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        {isNotice ? (
                          <span className="rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-extrabold text-white">
                            {post.is_pinned ? '📌 필독 고정공지' : '📢 일반공지'}
                          </span>
                        ) : post.type === 'free' ? (
                          <span className="rounded-md bg-indigo-100 px-2.5 py-1 text-[11px] font-extrabold text-indigo-800">
                            {post.is_pinned ? '📌 고정 자유글' : '🗣️ 단골 자유글'}
                          </span>
                        ) : post.type === 'review' ? (
                          <>
                            <span className="rounded-md bg-rose-100 px-2.5 py-1 text-[11px] font-extrabold text-rose-800">
                              📸 포토리뷰
                            </span>
                            <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-800">
                              ★ {post.rating ?? 5}.0
                            </span>
                            {post.product_name && (
                              <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-bold text-slate-600">
                                {post.product_name}
                              </span>
                            )}
                          </>
                        ) : post.reply_content ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2.5 py-1 text-[11px] font-extrabold text-emerald-800">
                            <CheckCircle2 className="h-3.5 w-3.5" /> 답변완료
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2.5 py-1 text-[11px] font-extrabold text-amber-800">
                            <Clock className="h-3.5 w-3.5" /> 답변대기
                          </span>
                        )}

                        <h3 className="text-base font-extrabold text-slate-900">{post.title}</h3>
                      </div>

                      <p className="mt-1.5 text-xs text-slate-400">
                        작성자: <strong className="text-slate-700">{post.author_name}</strong>
                        {post.author_phone ? ` (${post.author_phone})` : ''} · 조회수 {post.views}회 · ❤️ 공감{' '}
                        {post.likes || 0} · 💬 댓글 {comments.length} ·{' '}
                        {new Date(post.created_at).toLocaleString('ko-KR')}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {canPin && (
                        <button
                          type="button"
                          onClick={() => handleTogglePin(post)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-bold ${
                            post.is_pinned
                              ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <Pin className="h-3.5 w-3.5" />
                          {post.is_pinned ? '상단고정 해제' : '상단 필독고정'}
                        </button>
                      )}

                      {!isNotice && (
                        <button
                          type="button"
                          onClick={() => {
                            setReplyOpenId(isReplying ? null : post.id);
                            setReplyDraft(post.reply_content || '');
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-500"
                        >
                          <MessageSquareReply className="h-3.5 w-3.5" />
                          {post.reply_content ? '공식답변 수정' : '공식답변 달기'}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleDeletePost(post.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> 글 삭제
                      </button>
                    </div>
                  </div>

                  {/* 글 본문 & 첨부 이미지 */}
                  <div className="mt-4 flex flex-col gap-3 rounded-2xl bg-slate-50 p-4 sm:flex-row sm:items-start">
                    {post.image_url && (
                      <a
                        href={post.image_url}
                        target="_blank"
                        rel="noreferrer"
                        className="shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={post.image_url}
                          alt={post.title}
                          className="h-24 w-24 object-cover transition hover:scale-105"
                        />
                      </a>
                    )}
                    <p className="whitespace-pre-line text-xs leading-relaxed text-slate-700 sm:text-sm">
                      {post.content}
                    </p>
                  </div>

                  {/* 댓글 관리 스레드 + 사장님 인라인 댓글 달기 */}
                  <div className="mt-3 space-y-2.5 rounded-2xl border border-slate-200/80 bg-white p-4">
                    <div className="flex items-center justify-between">
                      <p className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700">
                        <MessageCircle className="h-3.5 w-3.5 text-indigo-600" />
                        <span>실시간 댓글 ({comments.length}개)</span>
                      </p>
                      <span className="text-[11px] text-slate-400">
                        댓글 삭제 및 관리자 댓글 즉시 반영
                      </span>
                    </div>

                    {comments.length > 0 && (
                      <div className="space-y-1.5">
                        {comments.map((cmt) => {
                          const isOwner =
                            Boolean(cmt.is_admin) ||
                            cmt.author_name.includes('스토어 관리자') ||
                            cmt.author_name.includes('사장님');
                          return (
                            <div
                              key={cmt.id}
                              className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                                isOwner
                                  ? 'border-emerald-200 bg-emerald-50/60'
                                  : 'border-slate-100 bg-slate-50'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="inline-flex items-center gap-1.5">
                                  <span className="font-extrabold text-slate-800">
                                    {cmt.author_name}
                                  </span>
                                  {isOwner && (
                                    <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                                      👑 스토어 관리자
                                    </span>
                                  )}
                                </div>
                                <span className="ml-2 text-slate-700">{cmt.content}</span>
                              </div>

                              <div className="flex items-center gap-2.5">
                                <span className="text-[10px] text-slate-400">
                                  {new Date(cmt.created_at).toLocaleString('ko-KR')}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteComment(post.id, cmt.id)}
                                  className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-50"
                                >
                                  <Trash2 className="h-3 w-3" /> 댓글 삭제
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {renderAdminCommentForm(post.id)}
                  </div>

                  {/* 이미 등록된 공식 답변 표시 */}
                  {post.reply_content && !isReplying && (
                    <div className="mt-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs leading-relaxed text-emerald-950">
                      <p className="font-extrabold text-emerald-800">↳ 스토어 관리자 등록 공식답변:</p>
                      <p className="mt-1 whitespace-pre-line">{post.reply_content}</p>
                    </div>
                  )}

                  {/* 공식 답변 입력창 */}
                  {isReplying && (
                    <div className="mt-4 space-y-2.5 rounded-2xl border border-emerald-300 bg-emerald-50/40 p-4">
                      <label className="block text-xs font-extrabold text-emerald-900">
                        스토어 관리자 공식 답변 작성 (저장 즉시 쇼핑몰 게시판에 노출됩니다)
                      </label>
                      <textarea
                        rows={3}
                        value={replyDraft}
                        onChange={(e) => setReplyDraft(e.target.value)}
                        placeholder="친절한 답변은 구매 전환율을 크게 높여줍니다!"
                        className="w-full rounded-xl border border-slate-300 bg-white p-3 text-xs leading-relaxed"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setReplyOpenId(null)}
                          className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-600"
                        >
                          취소
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveReply(post.id)}
                          className="rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-500"
                        >
                          답변 저장하기
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* 새 공지 / 자유글 작성 모달 */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleCreatePost}
            className="relative w-full max-w-lg rounded-3xl bg-white p-7 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setCreateModalOpen(false)}
              className="absolute right-4 top-4 rounded-full p-2 text-slate-400 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>

            <h3 className="text-xl font-black text-slate-900">새 공지 · 커뮤니티 글 올리기</h3>
            <p className="mt-1 text-xs text-slate-500">
              등록 즉시 쇼핑몰 커뮤니티 게시판에 실시간으로 게시되며 댓글 소통이 가능합니다.
            </p>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setCreateType('notice')}
                className={`flex-1 rounded-xl border py-2.5 text-xs font-extrabold transition ${
                  createType === 'notice'
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                📢 매장 공지사항
              </button>
              <button
                type="button"
                onClick={() => setCreateType('free')}
                className={`flex-1 rounded-xl border py-2.5 text-xs font-extrabold transition ${
                  createType === 'free'
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                🗣️ 단골 자유게시판 글
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">제목 *</label>
                <input
                  type="text"
                  required
                  value={createTitle}
                  onChange={(e) => setCreateTitle(e.target.value)}
                  placeholder={
                    createType === 'notice'
                      ? '예: 추석 연휴 택배 마감 및 매장 픽업 안내'
                      : '예: 이번 주 신메뉴 시식 후기 댓글 이벤트!'
                  }
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-bold"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">내용 *</label>
                <textarea
                  rows={5}
                  required
                  value={createContent}
                  onChange={(e) => setCreateContent(e.target.value)}
                  placeholder="단골 고객님들께 전하고 싶은 내용을 작성해 주세요."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-slate-50 p-3 text-xs font-bold text-slate-800">
                <input
                  type="checkbox"
                  checked={createPinned}
                  onChange={(e) => setCreatePinned(e.target.checked)}
                  className="h-4 w-4 accent-slate-900"
                />
                📌 게시판 맨 위에 [필독/고정글]로 고정하기
              </label>
            </div>

            <button
              type="submit"
              className="mt-6 w-full rounded-2xl bg-slate-900 py-3.5 text-sm font-extrabold text-white hover:bg-slate-800"
            >
              {createType === 'notice' ? '공지사항 게시하기' : '자유게시판 글 올리기'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

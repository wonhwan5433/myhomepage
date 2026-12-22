'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Megaphone,
  MessageCircleQuestion,
  Pin,
  ChevronDown,
  PenSquare,
  CheckCircle2,
  Clock,
  X,
  Heart,
  MessageCircle,
  Send,
  Users,
} from 'lucide-react';
import StudioIndexBadge from '@/components/store/StudioIndexBadge';
import { BoardPostItem, StoreConfig, StoreLayoutStyle } from '@/types/store';

interface StoreBoardSectionProps {
  primaryColor: string;
  brandName: string;
  layoutStyle: StoreLayoutStyle;
  communityConfig?: StoreConfig['sections']['community'];
  showStudioIndex?: boolean;
}

export default function StoreBoardSection({
  primaryColor,
  brandName,
  layoutStyle,
  communityConfig,
  showStudioIndex = false,
}: StoreBoardSectionProps) {
  const [posts, setPosts] = useState<BoardPostItem[]>([]);
  const [activeTab, setActiveTab] = useState<'all' | 'free' | 'notice' | 'inquiry'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});

  // 글쓰기 모달 상태 (자유게시판 / 1:1 문의 겸용)
  const [writeOpen, setWriteOpen] = useState(false);
  const [writeType, setWriteType] = useState<'free' | 'inquiry'>('free');
  const [authorName, setAuthorName] = useState('');
  const [authorPhone, setAuthorPhone] = useState('');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // 댓글 작성 드래프트 (게시글 id별 관리)
  const [commentAuthorMap, setCommentAuthorMap] = useState<Record<string, string>>({});
  const [commentTextMap, setCommentTextMap] = useState<Record<string, string>>({});
  const [commentBusyId, setCommentBusyId] = useState<string | null>(null);

  const loadPosts = async () => {
    try {
      const res = await fetch('/api/board');
      const data = await res.json();
      setPosts(data.posts || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadPosts();
    const handleBoardUpdated = () => {
      loadPosts();
    };
    window.addEventListener('gadoory:board-updated', handleBoardUpdated);
    return () => {
      window.removeEventListener('gadoory:board-updated', handleBoardUpdated);
    };
  }, []);

  const enableFreeBoard = communityConfig?.enableFreeBoard !== false;
  const enableNotice = communityConfig?.enableNotice !== false;
  const enableQna = communityConfig?.enableQna !== false;

  const visiblePosts = useMemo(() => {
    return posts.filter((p) => {
      if (p.type === 'review') return false;
      if (p.type === 'free' && !enableFreeBoard) return false;
      if (p.type === 'notice' && !enableNotice) return false;
      if (p.type === 'inquiry' && !enableQna) return false;
      return true;
    });
  }, [posts, enableFreeBoard, enableNotice, enableQna]);

  const didAutoExpandRef = useRef(false);
  useEffect(() => {
    if (didAutoExpandRef.current || visiblePosts.length === 0) return;
    didAutoExpandRef.current = true;
    const firstFree = visiblePosts.find((p) => p.type === 'free');
    setExpandedId((firstFree || visiblePosts[0]).id);
  }, [visiblePosts]);

  const filtered = useMemo(() => {
    return visiblePosts.filter((p) => (activeTab === 'all' ? true : p.type === activeTab));
  }, [visiblePosts, activeTab]);

  if (communityConfig?.enabled === false) {
    return null;
  }
  if (!enableFreeBoard && !enableNotice && !enableQna) {
    return null;
  }

  const handleTogglePost = (post: BoardPostItem) => {
    const nextOpen = expandedId === post.id ? null : post.id;
    setExpandedId(nextOpen);
    if (nextOpen) {
      fetch('/api/board', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: post.id, views: (post.views || 0) + 1 }),
      }).catch(() => {});
    }
  };

  const handleOpenWriteModal = (mode: 'free' | 'inquiry') => {
    setWriteType(mode);
    setWriteOpen(true);
  };

  const handleSubmitPost = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/board', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: writeType,
          author_name: authorName,
          author_phone: authorPhone,
          title,
          content,
        }),
      });
      if (res.ok) {
        setAuthorName('');
        setAuthorPhone('');
        setTitle('');
        setContent('');
        setWriteOpen(false);
        setActiveTab(writeType);
        await loadPosts();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleLikePost = async (post: BoardPostItem) => {
    if (likedIds[post.id]) return;
    setLikedIds((prev) => ({ ...prev, [post.id]: true }));
    setPosts((prev) =>
      prev.map((item) =>
        item.id === post.id ? { ...item, likes: (item.likes || 0) + 1 } : item
      )
    );
    await fetch('/api/board', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: post.id, incrementLikes: true }),
    }).catch(() => {});
  };

  const handleAddComment = async (postId: string, e: React.FormEvent) => {
    e.preventDefault();
    const commentText = (commentTextMap[postId] || '').trim();
    if (!commentText) return;
    const commentAuthor = (commentAuthorMap[postId] || '').trim() || '단골고객';

    setCommentBusyId(postId);
    try {
      const res = await fetch('/api/board', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: postId,
          newComment: {
            author_name: commentAuthor,
            content: commentText,
          },
        }),
      });
      if (res.ok) {
        setCommentTextMap((prev) => ({ ...prev, [postId]: '' }));
        await loadPosts();
      }
    } finally {
      setCommentBusyId(null);
    }
  };

  const freeCount = visiblePosts.filter((p) => p.type === 'free').length;
  const noticeCount = visiblePosts.filter((p) => p.type === 'notice').length;
  const inquiryCount = visiblePosts.filter((p) => p.type === 'inquiry').length;

  const sectionTitle = communityConfig?.title || '단골 커뮤니티 · 공지·문의 게시판';
  const sectionSubtitle =
    communityConfig?.subtitle ||
    '단골 고객님들의 자유로운 소통과 매장 공지사항, 1:1 문의를 한곳에서 나누세요.';

  const sectionBgClass =
    layoutStyle === 'editorial'
      ? 'border-t border-stone-300 bg-[#EFECE4]/60 py-16 sm:py-24'
      : layoutStyle === 'beauty'
      ? 'border-t border-stone-200/80 bg-[#F4F3EE] py-16 sm:py-24'
      : 'border-t border-slate-200/80 bg-slate-50/70 py-16 sm:py-24';

  const tabs: { id: 'all' | 'free' | 'notice' | 'inquiry'; label: string }[] = [
    { id: 'all', label: `전체 (${visiblePosts.length})` },
  ];
  if (enableFreeBoard) {
    tabs.push({ id: 'free', label: `🗣️ 단골 자유게시판 (${freeCount})` });
  }
  if (enableNotice) {
    tabs.push({ id: 'notice', label: `📢 매장 공지사항 (${noticeCount})` });
  }
  if (enableQna) {
    tabs.push({ id: 'inquiry', label: `💬 1:1 고객 문의 (${inquiryCount})` });
  }

  return (
    <section id="board" className={sectionBgClass}>
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        {/* 헤더 */}
        <div
          id="board-heading"
          className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"
        >
          <div>
            <StudioIndexBadge
              show={showStudioIndex}
              code="5-3"
              label="커뮤니티 · 라운지"
              sectionFilter="community"
              editorAnchorId="editor-5-3"
              className="mb-2"
            />
            <span
              id="field-board-badge"
              className="block w-fit text-xs font-semibold uppercase tracking-wider"
              style={{ color: primaryColor }}
            >
              {communityConfig?.badge || 'COMMUNITY & LOUNGE'}
            </span>
            <h2
              id="field-board-title"
              className={`mt-1 w-fit text-2xl font-semibold text-slate-900 sm:text-3xl ${
                layoutStyle === 'editorial' ? 'font-serif-kr font-bold text-stone-900' : ''
              }`}
            >
              {sectionTitle}
            </h2>
            <p id="field-board-subtitle" className="mt-1 w-fit text-xs text-slate-500 sm:text-sm">
              {sectionSubtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {enableFreeBoard && (
              <button
                type="button"
                onClick={() => handleOpenWriteModal('free')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 shadow-xs transition hover:bg-slate-50"
              >
                <Users className="h-3.5 w-3.5" style={{ color: primaryColor }} />
                <span>단골 자유글 쓰기</span>
              </button>
            )}
            {enableQna && (
              <button
                type="button"
                onClick={() => handleOpenWriteModal('inquiry')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:opacity-95"
                style={{ backgroundColor: primaryColor }}
              >
                <PenSquare className="h-3.5 w-3.5" />
                <span>1:1 문의하기</span>
              </button>
            )}
          </div>
        </div>

        {/* 탭 필터 */}
        <div className="mt-7 flex flex-wrap gap-2">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-xl px-4 py-2 text-xs font-medium transition ${
                  active
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* 게시글 목록 */}
        <div
          className={`mt-5 overflow-hidden rounded-3xl border shadow-xs ${
            layoutStyle === 'editorial'
              ? 'border-stone-300 bg-[#FAF8F4]'
              : 'border-slate-200 bg-white'
          }`}
        >
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">
              등록된 게시글이 없습니다. 첫 번째 글을 남겨 단골분들과 소통해 보세요!
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filtered.map((post, postIdx) => {
                const isOpen = expandedId === post.id;
                const isNotice = post.type === 'notice';
                const isFree = post.type === 'free';
                const isAnswered = Boolean(post.reply_content);
                const commentCount = (post.comments || []).length;
                const likeCount = post.likes || 0;

                return (
                  <div key={post.id} id={`board-post-${post.id}`}>
                    <button
                      type="button"
                      onClick={() => handleTogglePost(post)}
                      className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition hover:bg-slate-50/80 sm:px-6"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {showStudioIndex && (
                            <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950">
                              5-3 #{postIdx + 1}
                            </span>
                          )}
                          {isNotice ? (
                            <span
                              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-white"
                              style={{ backgroundColor: primaryColor }}
                            >
                              {post.is_pinned ? (
                                <Pin className="h-3 w-3" />
                              ) : (
                                <Megaphone className="h-3 w-3" />
                              )}
                              {post.is_pinned ? '필독공지' : '공지'}
                            </span>
                          ) : isFree ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                              <Users className="h-3 w-3" /> 단골라운지
                            </span>
                          ) : isAnswered ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                              <CheckCircle2 className="h-3 w-3" /> 답변완료
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                              <Clock className="h-3 w-3" /> 답변대기
                            </span>
                          )}

                          <span className="truncate text-sm font-medium text-slate-900">
                            {post.title}
                          </span>

                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-medium ${
                              commentCount > 0
                                ? 'bg-indigo-50 text-indigo-700'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            <MessageCircle className="h-3 w-3" />
                            {commentCount > 0 ? `댓글 ${commentCount}` : '댓글 쓰기'}
                          </span>
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-2.5 text-[11px] text-slate-400">
                          <span>작성자: {post.author_name}</span>
                          <span>·</span>
                          <span>{new Date(post.created_at).toLocaleDateString('ko-KR')}</span>
                          {likeCount > 0 && (
                            <>
                              <span>·</span>
                              <span className="inline-flex items-center gap-1 text-rose-500">
                                <Heart className="h-3 w-3 fill-rose-500" /> {likeCount}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-slate-400 transition ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {isOpen && (
                      <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-5 text-sm sm:px-6">
                        <p className="whitespace-pre-line leading-relaxed text-slate-700">
                          {post.content}
                        </p>

                        {/* 공감하기 + 댓글 개수 바 */}
                        <div className="mt-4 flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => handleLikePost(post)}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                              likedIds[post.id]
                                ? 'border-rose-200 bg-rose-50 text-rose-600'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <Heart
                              className={`h-3.5 w-3.5 ${
                                likedIds[post.id] ? 'fill-rose-500 text-rose-500' : ''
                              }`}
                            />
                            <span>공감하기 ({likeCount})</span>
                          </button>

                          <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                            <MessageCircle className="h-3.5 w-3.5" />
                            댓글 {commentCount}개
                          </span>
                        </div>

                        {/* 사장님 공식 답변 */}
                        {post.reply_content && (
                          <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                              <MessageCircleQuestion className="h-4 w-4" />
                              <span>↳ {brandName} 사장님 공식 답변</span>
                            </div>
                            <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-slate-800 sm:text-sm">
                              {post.reply_content}
                            </p>
                          </div>
                        )}

                        {/* 단골 실시간 댓글 목록 & 작성 폼 */}
                        <div className="mt-4 space-y-2.5 border-t border-slate-200/80 pt-4">
                          <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                            <MessageCircle className="h-3.5 w-3.5 text-slate-500" />
                            <span>실시간 댓글 ({commentCount})</span>
                          </p>

                          {(post.comments || []).map((cmt) => {
                            const isOwner = Boolean(cmt.is_admin) || cmt.author_name.includes('사장님');
                            return (
                              <div
                                key={cmt.id}
                                className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                                  isOwner
                                    ? 'border-emerald-200 bg-emerald-50/70'
                                    : 'border-slate-200/70 bg-white'
                                }`}
                              >
                                <div className="flex items-center justify-between text-[11px] text-slate-400">
                                  <div className="flex items-center gap-1.5">
                                    <strong className="font-medium text-slate-800">
                                      {cmt.author_name}
                                    </strong>
                                    {isOwner && (
                                      <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-medium text-white">
                                        👑 사장님
                                      </span>
                                    )}
                                  </div>
                                  <span>
                                    {new Date(cmt.created_at).toLocaleDateString('ko-KR')}
                                  </span>
                                </div>
                                <p className="mt-1 text-slate-700">{cmt.content}</p>
                              </div>
                            );
                          })}

                          <form
                            onSubmit={(e) => handleAddComment(post.id, e)}
                            className="flex flex-col gap-2 pt-1 sm:flex-row"
                          >
                            <input
                              type="text"
                              value={commentAuthorMap[post.id] || ''}
                              onChange={(e) =>
                                setCommentAuthorMap((prev) => ({
                                  ...prev,
                                  [post.id]: e.target.value,
                                }))
                              }
                              placeholder="닉네임"
                              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:w-28"
                            />
                            <input
                              type="text"
                              required
                              value={commentTextMap[post.id] || ''}
                              onChange={(e) =>
                                setCommentTextMap((prev) => ({
                                  ...prev,
                                  [post.id]: e.target.value,
                                }))
                              }
                              placeholder="따뜻한 댓글을 남겨주세요..."
                              className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs"
                            />
                            <button
                              type="submit"
                              disabled={commentBusyId === post.id}
                              className="inline-flex items-center justify-center gap-1 rounded-xl bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                            >
                              <Send className="h-3 w-3" />
                              <span>{commentBusyId === post.id ? '등록...' : '댓글 등록'}</span>
                            </button>
                          </form>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 자유글 / 고객 문의 작성 모달 */}
      {writeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSubmitPost}
            className="relative w-full max-w-lg rounded-3xl bg-white p-7 text-slate-900 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setWriteOpen(false)}
              className="absolute right-4 top-4 rounded-full p-2 text-slate-400 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-2">
              {enableFreeBoard && (
                <button
                  type="button"
                  onClick={() => setWriteType('free')}
                  className={`rounded-full px-3.5 py-1 text-xs font-medium transition ${
                    writeType === 'free'
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-200 text-slate-600'
                  }`}
                >
                  🗣️ 단골 자유글
                </button>
              )}
              {enableQna && (
                <button
                  type="button"
                  onClick={() => setWriteType('inquiry')}
                  className={`rounded-full px-3.5 py-1 text-xs font-medium transition ${
                    writeType === 'inquiry'
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-200 text-slate-600'
                  }`}
                >
                  💬 1:1 문의
                </button>
              )}
            </div>

            <h3 className="mt-3 text-lg font-semibold text-slate-900">
              {writeType === 'free'
                ? '단골 라운지에 이야기 남기기'
                : '사장님께 1:1 문의 남기기'}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              {writeType === 'free'
                ? '사용 팁, 추천 조합, 방문 소감을 다른 단골분들과 자유롭게 나누세요.'
                : '단체주문, 배송일정, 상품 궁금한 점을 남겨주시면 사장님이 직접 답변해 드립니다.'}
            </p>

            <div className="mt-5 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    작성자 성함/닉네임 *
                  </label>
                  <input
                    type="text"
                    required
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    placeholder="홍길동"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    연락처 ({writeType === 'inquiry' ? '답변 알림용' : '선택'})
                  </label>
                  <input
                    type="tel"
                    value={authorPhone}
                    onChange={(e) => setAuthorPhone(e.target.value)}
                    placeholder="010-1234-5678"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">제목 *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    writeType === 'free'
                      ? '예: 너무 만족스러워서 재구매 꿀팁 공유해요!'
                      : '예: 선물세트 대량 주문 관련 문의드립니다'
                  }
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">내용 *</label>
                <textarea
                  rows={4}
                  required
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="이야기를 편하게 적어주세요."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-6 w-full rounded-2xl py-3.5 text-sm font-semibold text-white shadow-md transition hover:opacity-95 disabled:opacity-50"
              style={{ backgroundColor: primaryColor }}
            >
              {submitting
                ? '등록 중...'
                : writeType === 'free'
                ? '자유게시판에 올리기'
                : '문의글 등록하기'}
            </button>
          </form>
        </div>
      )}
    </section>
  );
}

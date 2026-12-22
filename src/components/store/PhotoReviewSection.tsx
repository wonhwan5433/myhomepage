'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  Star,
  Heart,
  X,
  CheckCircle2,
  MessageSquare,
  MessageCircle,
  Send,
} from 'lucide-react';
import ImagePickerField from '@/components/ui/ImagePickerField';
import StudioIndexBadge from '@/components/store/StudioIndexBadge';
import {
  BoardCommentItem,
  BoardPostItem,
  PhotoReviewItem,
  ProductItem,
  StoreConfig,
  StoreLayoutStyle,
} from '@/types/store';

interface PhotoReviewSectionProps {
  photoReviewsConfig?: StoreConfig['sections']['photoReviews'];
  products: ProductItem[];
  primaryColor: string;
  brandName: string;
  layoutStyle: StoreLayoutStyle;
  showStudioIndex?: boolean;
}

interface UnifiedPhotoReview {
  id: string;
  author: string;
  productName: string;
  rating: number;
  imageUrl: string;
  title?: string;
  content: string;
  likes: number;
  createdAt: string;
  replyContent?: string | null;
  comments: BoardCommentItem[];
  fromBoard: boolean;
}

export default function PhotoReviewSection({
  photoReviewsConfig,
  products,
  primaryColor,
  brandName,
  layoutStyle,
  showStudioIndex = false,
}: PhotoReviewSectionProps) {
  const [boardReviews, setBoardReviews] = useState<BoardPostItem[]>([]);
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});
  const [localLikesOffset, setLocalLikesOffset] = useState<Record<string, number>>({});
  const [selectedReview, setSelectedReview] = useState<UnifiedPhotoReview | null>(null);
  const [reviewCommentAuthor, setReviewCommentAuthor] = useState('');
  const [reviewCommentText, setReviewCommentText] = useState('');
  const [reviewCommentBusy, setReviewCommentBusy] = useState(false);

  // 포토후기 작성 모달 상태
  const [writeOpen, setWriteOpen] = useState(false);
  const [authorName, setAuthorName] = useState('');
  const [authorPhone, setAuthorPhone] = useState('');
  const [productName, setProductName] = useState(products[0]?.name || '');
  const [rating, setRating] = useState(5);
  const [imageUrl, setImageUrl] = useState(products[0]?.imageUrl || '');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState<string | null>(null);

  const loadBoardReviews = async () => {
    try {
      const res = await fetch('/api/board');
      const data = await res.json();
      const allPosts = (data.posts || []) as BoardPostItem[];
      setBoardReviews(allPosts.filter((p) => p.type === 'review'));
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadBoardReviews();
  }, []);

  useEffect(() => {
    if (products.length > 0 && !productName) {
      setProductName(products[0].name);
      if (!imageUrl) setImageUrl(products[0].imageUrl);
    }
  }, [products, productName, imageUrl]);

  const mapBoardPostToReview = (
    p: BoardPostItem,
    likesOffset = 0
  ): UnifiedPhotoReview => ({
    id: p.id,
    author: p.author_name || '단골고객',
    productName: p.product_name || products[0]?.name || '시그니처 상품',
    rating: p.rating || 5,
    imageUrl:
      p.image_url ||
      products[0]?.imageUrl ||
      'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80',
    title: p.title,
    content: p.content,
    likes: (p.likes || 0) + likesOffset,
    createdAt: p.created_at ? p.created_at.slice(0, 10) : '',
    replyContent: p.reply_content,
    comments: p.comments || [],
    fromBoard: true,
  });

  const unifiedList: UnifiedPhotoReview[] = useMemo(() => {
    const boardMapped: UnifiedPhotoReview[] = boardReviews.map((p) =>
      mapBoardPostToReview(p, localLikesOffset[p.id] || 0)
    );

    const configMapped: UnifiedPhotoReview[] = (
      (photoReviewsConfig?.items || []) as PhotoReviewItem[]
    )
      .filter(
        (item) =>
          !boardReviews.some(
            (b) =>
              b.id === item.id ||
              (b.image_url === item.imageUrl && b.author_name === item.author)
          )
      )
      .map((item) => ({
        id: item.id,
        author: item.author,
        productName: item.productName,
        rating: item.rating || 5,
        imageUrl: item.imageUrl,
        content: item.content,
        likes: (item.likes || 0) + (localLikesOffset[item.id] || 0),
        createdAt: item.createdAt || '',
        comments: [],
        fromBoard: false,
      }));

    return [...boardMapped, ...configMapped];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardReviews, photoReviewsConfig, products, localLikesOffset]);

  if (photoReviewsConfig?.enabled === false) {
    return null;
  }

  if (photoReviewsConfig === undefined && unifiedList.length === 0) {
    return null;
  }

  const sectionTitle =
    photoReviewsConfig?.title || '단골 고객님들의 실시간 포토 리뷰';
  const sectionSubtitle =
    photoReviewsConfig?.subtitle ||
    '직접 받아보신 실물 인증샷과 솔직한 후기를 확인하세요.';

  const handleToggleLike = async (rev: UnifiedPhotoReview) => {
    if (likedIds[rev.id]) return;
    setLikedIds((prev) => ({ ...prev, [rev.id]: true }));
    setLocalLikesOffset((prev) => ({ ...prev, [rev.id]: (prev[rev.id] || 0) + 1 }));
    if (selectedReview?.id === rev.id) {
      setSelectedReview({ ...rev, likes: rev.likes + 1 });
    }

    if (rev.fromBoard) {
      await fetch('/api/board', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: rev.id, incrementLikes: true }),
      }).catch(() => {});
    }
  };

  const handleAddReviewComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReview || !reviewCommentText.trim()) return;
    const newComment = {
      author_name: reviewCommentAuthor.trim() || '단골고객',
      content: reviewCommentText.trim(),
    };

    setReviewCommentBusy(true);
    try {
      if (selectedReview.fromBoard) {
        const res = await fetch('/api/board', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: selectedReview.id, newComment }),
        });
        if (res.ok) {
          const data = (await res.json()) as { post?: BoardPostItem };
          if (data.post) {
            setSelectedReview(
              mapBoardPostToReview(data.post, localLikesOffset[data.post.id] || 0)
            );
          }
          setReviewCommentText('');
          await loadBoardReviews();
        }
      } else {
        const initialComment: BoardCommentItem = {
          id: `cmt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          author_name: newComment.author_name,
          content: newComment.content,
          created_at: new Date().toISOString(),
        };
        const res = await fetch('/api/board', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: 'review',
            title: selectedReview.title || selectedReview.content.slice(0, 28),
            content: selectedReview.content,
            author_name: selectedReview.author,
            image_url: selectedReview.imageUrl,
            rating: selectedReview.rating,
            product_name: selectedReview.productName,
            likes: selectedReview.likes,
            comments: [initialComment],
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { post?: BoardPostItem };
          if (data.post) {
            setSelectedReview(mapBoardPostToReview(data.post, 0));
          }
          setReviewCommentText('');
          await loadBoardReviews();
        }
      }
    } finally {
      setReviewCommentBusy(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authorName.trim() || !content.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/board', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'review',
          title: title.trim() || content.trim().slice(0, 28),
          content: content.trim(),
          author_name: authorName.trim(),
          author_phone: authorPhone.trim(),
          image_url:
            imageUrl.trim() ||
            products[0]?.imageUrl ||
            'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80',
          rating,
          product_name: productName || products[0]?.name || '추천 상품',
        }),
      });
      if (res.ok) {
        setAuthorName('');
        setAuthorPhone('');
        setTitle('');
        setContent('');
        setRating(5);
        setWriteOpen(false);
        setSubmitMessage('소중한 포토 리뷰가 등록되었습니다!');
        setTimeout(() => setSubmitMessage(null), 3500);
        await loadBoardReviews();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const sectionBgClass =
    layoutStyle === 'editorial'
      ? 'border-t border-stone-300 bg-[#FAF8F4] py-16 sm:py-24'
      : layoutStyle === 'beauty'
      ? 'border-t border-stone-200/80 bg-[#FAF9F6] py-16 sm:py-24'
      : 'border-t border-slate-200/80 bg-white py-16 sm:py-24';

  return (
    <section id="photo-reviews" className={sectionBgClass}>
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div
          id="photo-reviews-heading"
          className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"
        >
          <div>
            <StudioIndexBadge
              show={showStudioIndex}
              code="5-1"
              label="포토리뷰 갤러리"
              sectionFilter="community"
              editorAnchorId="editor-5-1"
              className="mb-2"
            />
            <span
              id="field-photoreview-badge"
              className="inline-flex w-fit items-center gap-1.5 text-xs font-semibold uppercase tracking-wider"
              style={{ color: primaryColor }}
            >
              <Camera className="h-3.5 w-3.5" />{' '}
              {photoReviewsConfig?.badge || 'PHOTO REVIEW GALLERY'}
            </span>
            <h2
              id="field-photoreview-title"
              className={`mt-1.5 w-fit text-2xl font-semibold text-slate-900 sm:text-3xl ${
                layoutStyle === 'editorial' ? 'font-serif-kr font-bold text-stone-900' : ''
              }`}
            >
              {sectionTitle}
            </h2>
            <p id="field-photoreview-subtitle" className="mt-1.5 w-fit text-xs text-slate-500 sm:text-sm">
              {sectionSubtitle}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setWriteOpen(true)}
            className="inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-xs font-semibold text-white shadow-sm transition hover:opacity-95 sm:text-sm"
            style={{ backgroundColor: primaryColor }}
          >
            <Camera className="h-4 w-4" />
            <span>포토 후기 올리기</span>
          </button>
        </div>

        {submitMessage && (
          <div className="mt-5 flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>{submitMessage}</span>
          </div>
        )}

        {unifiedList.length === 0 ? (
          <div className="mt-8 rounded-3xl border border-dashed border-slate-200 bg-slate-50/70 py-14 text-center">
            <p className="text-sm font-medium text-slate-500">
              아직 등록된 포토 리뷰가 없습니다. 첫 번째 포토 후기의 주인공이 되어보세요!
            </p>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-2 gap-4 sm:gap-5 md:grid-cols-4">
            {unifiedList.map((rev, revIdx) => (
              <article
                key={rev.id}
                id={`photoreview-card-${rev.id}`}
                onClick={() => setSelectedReview(rev)}
                className="group cursor-pointer overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs transition duration-300 hover:-translate-y-0.5 hover:shadow-lg"
              >
                <div className="relative aspect-square overflow-hidden bg-slate-100">
                  {showStudioIndex && (
                    <div
                      className="absolute left-2.5 top-2.5 z-10"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <StudioIndexBadge
                        show={showStudioIndex}
                        code={`5-1 #${revIdx + 1}`}
                        label={`포토리뷰 #${revIdx + 1}`}
                        sectionFilter="community"
                        editorAnchorId="editor-5-1"
                      />
                    </div>
                  )}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={rev.imageUrl}
                    alt={rev.productName}
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent px-3 py-2.5 text-white">
                    <div className="flex items-center gap-0.5 text-amber-300">
                      {Array.from({ length: rev.rating }).map((_, idx) => (
                        <Star key={idx} className="h-3 w-3 fill-amber-300" />
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-black/35 px-2 py-0.5 text-[10px] font-medium backdrop-blur-xs">
                        <MessageCircle className="h-3 w-3 text-white" />
                        {rev.comments.length}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-black/35 px-2 py-0.5 text-[10px] font-medium backdrop-blur-xs">
                        <Heart
                          className={`h-3 w-3 ${
                            likedIds[rev.id] ? 'fill-rose-500 text-rose-500' : 'text-white'
                          }`}
                        />
                        {rev.likes}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="p-3.5">
                  <span
                    className="inline-block max-w-full truncate rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600"
                  >
                    {rev.productName}
                  </span>
                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-700">
                    {rev.content}
                  </p>
                  <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-400">
                    <span className="font-medium text-slate-600">{rev.author}</span>
                    <span>{rev.createdAt}</span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* 포토리뷰 상세 라이트박스 모달 */}
      {selectedReview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
          <div className="relative grid max-h-[90vh] w-full max-w-3xl overflow-hidden rounded-3xl bg-white shadow-2xl md:grid-cols-2">
            <button
              type="button"
              onClick={() => setSelectedReview(null)}
              className="absolute right-3.5 top-3.5 z-10 rounded-full bg-white/90 p-2 text-slate-500 shadow-sm hover:bg-white hover:text-slate-900"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="aspect-square bg-slate-100 md:h-full">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={selectedReview.imageUrl}
                alt={selectedReview.productName}
                className="h-full w-full object-cover"
              />
            </div>

            <div className="flex max-h-[55vh] flex-col justify-between overflow-y-auto p-6 md:max-h-[560px]">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className="rounded-full px-2.5 py-0.5 text-[11px] font-medium text-white"
                    style={{ backgroundColor: primaryColor }}
                  >
                    실구매 포토후기
                  </span>
                  <div className="flex items-center gap-0.5 text-amber-400">
                    {Array.from({ length: selectedReview.rating }).map((_, idx) => (
                      <Star key={idx} className="h-3.5 w-3.5 fill-amber-400" />
                    ))}
                  </div>
                </div>

                <p className="mt-3 text-xs font-medium text-slate-500">
                  구매 상품: {selectedReview.productName}
                </p>
                {selectedReview.title && (
                  <h4 className="mt-1 text-base font-semibold text-slate-900">
                    {selectedReview.title}
                  </h4>
                )}
                <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                  {selectedReview.content}
                </p>

                {selectedReview.replyContent && (
                  <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                      <MessageSquare className="h-3.5 w-3.5" />
                      <span>{brandName} 사장님 답글</span>
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-700">
                      {selectedReview.replyContent}
                    </p>
                  </div>
                )}

                {/* 실시간 댓글 영역 */}
                <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-4">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <MessageCircle className="h-3.5 w-3.5 text-slate-500" />
                    <span>댓글 {selectedReview.comments.length}개</span>
                  </p>

                  {selectedReview.comments.length === 0 ? (
                    <p className="text-[11px] text-slate-400">
                      아직 댓글이 없습니다. 첫 댓글을 남겨보세요!
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {selectedReview.comments.map((cmt) => {
                        const isOwner =
                          Boolean(cmt.is_admin) || cmt.author_name.includes('사장님');
                        return (
                          <div
                            key={cmt.id}
                            className={`rounded-xl border px-3 py-2 text-xs ${
                              isOwner
                                ? 'border-emerald-200 bg-emerald-50/70'
                                : 'border-slate-200/80 bg-slate-50/80'
                            }`}
                          >
                            <div className="flex items-center justify-between text-[10px] text-slate-400">
                              <div className="flex items-center gap-1.5">
                                <strong className="font-semibold text-slate-800">
                                  {cmt.author_name}
                                </strong>
                                {isOwner && (
                                  <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[9px] font-semibold text-white">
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
                    </div>
                  )}

                  <form onSubmit={handleAddReviewComment} className="space-y-1.5 pt-1">
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={reviewCommentAuthor}
                        onChange={(e) => setReviewCommentAuthor(e.target.value)}
                        placeholder="닉네임"
                        className="w-24 shrink-0 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900"
                      />
                      <input
                        type="text"
                        required
                        value={reviewCommentText}
                        onChange={(e) => setReviewCommentText(e.target.value)}
                        placeholder="포토 후기에 댓글을 남겨보세요..."
                        className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={reviewCommentBusy}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      <Send className="h-3 w-3" />
                      <span>{reviewCommentBusy ? '등록 중...' : '댓글 등록'}</span>
                    </button>
                  </form>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                <div className="text-xs text-slate-500">
                  <strong className="font-semibold text-slate-800">
                    {selectedReview.author}
                  </strong>{' '}
                  · {selectedReview.createdAt || '최근 작성'}
                </div>

                <button
                  type="button"
                  onClick={() => handleToggleLike(selectedReview)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                    likedIds[selectedReview.id]
                      ? 'border-rose-200 bg-rose-50 text-rose-600'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Heart
                    className={`h-3.5 w-3.5 ${
                      likedIds[selectedReview.id] ? 'fill-rose-500 text-rose-500' : ''
                    }`}
                  />
                  <span>도움돼요 ({selectedReview.likes})</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 포토 리뷰 작성 모달 */}
      {writeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSubmitReview}
            className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 text-slate-900 shadow-2xl sm:p-7"
          >
            <button
              type="button"
              onClick={() => setWriteOpen(false)}
              className="absolute right-4 top-4 rounded-full p-2 text-slate-400 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>

            <h3 className="text-lg font-semibold text-slate-900">📸 포토 리뷰 남기기</h3>
            <p className="mt-1 text-xs text-slate-500">
              연락처를 함께 입력하시면 단골 고객 DB에 자동 적립되어 감사 쿠폰 알림을 받으실 수 있습니다.
            </p>

            <div className="mt-5 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    작성자 성함 *
                  </label>
                  <input
                    type="text"
                    required
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    placeholder="김단골"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    연락처 (적립 쿠폰용)
                  </label>
                  <input
                    type="tel"
                    value={authorPhone}
                    onChange={(e) => setAuthorPhone(e.target.value)}
                    placeholder="010-1234-5678"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    구매 상품 선택
                  </label>
                  <select
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                  >
                    {products.map((prod) => (
                      <option key={prod.id} value={prod.name}>
                        {prod.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">만족도 별점</label>
                  <div className="flex h-9 items-center gap-1 rounded-xl border border-slate-200 px-3">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRating(star)}
                        className="p-0.5"
                      >
                        <Star
                          className={`h-4 w-4 ${
                            star <= rating
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-300'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <ImagePickerField
                  label="인증 사진 등록"
                  value={imageUrl}
                  onChange={setImageUrl}
                  maxWidth={800}
                  aspectClassName="h-16 w-16"
                />

                {/* 빠른 샘플 사진 선택 칩 */}
                {products.length > 0 && (
                  <div className="mt-2 flex items-center gap-2 overflow-x-auto pb-1">
                    <span className="shrink-0 text-[10px] text-slate-400">빠른 사진 선택:</span>
                    {products.slice(0, 4).map((prod) => (
                      <button
                        key={prod.id}
                        type="button"
                        onClick={() => setImageUrl(prod.imageUrl)}
                        className={`h-10 w-10 shrink-0 overflow-hidden rounded-lg border-2 ${
                          imageUrl === prod.imageUrl
                            ? 'border-slate-900'
                            : 'border-slate-200 opacity-75 hover:opacity-100'
                        }`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={prod.imageUrl}
                          alt={prod.name}
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">한줄 제목</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="예: 선물했는데 너무 만족스럽네요!"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">상세 후기 *</label>
                <textarea
                  rows={3}
                  required
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="실물로 받아보신 소감을 솔직하게 적어주세요."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-5 w-full rounded-2xl py-3.5 text-sm font-semibold text-white shadow-md transition hover:opacity-95 disabled:opacity-50"
              style={{ backgroundColor: primaryColor }}
            >
              {submitting ? '등록 중...' : '포토 리뷰 게시하기'}
            </button>
          </form>
        </div>
      )}
    </section>
  );
}


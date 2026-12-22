'use client';

import React, { useState, useMemo } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  ArrowLeft,
  ChevronUp,
  ExternalLink,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Star,
  Truck,
  RotateCcw,
  CheckCircle2,
} from 'lucide-react';
import { ProductItem, StoreConfig } from '@/types/store';

const CheckoutModal = dynamic(() => import('@/components/store/CheckoutModal'), { ssr: false });

interface ProductDetailClientProps {
  product: ProductItem;
  config: StoreConfig;
  relatedProducts: ProductItem[];
}

export default function ProductDetailClient({
  product,
  config,
  relatedProducts,
}: ProductDetailClientProps) {
  const primary = config.brand.primaryColor || '#3A3A3A';

  const galleryImages = useMemo(() => {
    const list = (product.galleryImages || []).filter(Boolean);
    if (list.length > 0) return list;
    return [product.imageUrl].filter(Boolean);
  }, [product.galleryImages, product.imageUrl]);

  const detailImages = useMemo(() => {
    return (product.detailImages || []).filter(Boolean);
  }, [product.detailImages]);

  const [selectedImage, setSelectedImage] = useState(galleryImages[0] || product.imageUrl);
  const [quantity, setQuantity] = useState(1);
  const [activeTab, setActiveTab] = useState<'detail' | 'delivery' | 'review'>('detail');
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [orderNotice, setOrderNotice] = useState<string | null>(null);

  const discountRate =
    product.originalPrice > product.price
      ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
      : 0;

  const totalPrice = product.price * quantity;
  const isFreeShipping = totalPrice >= 50000;

  const matchingReviews = useMemo(() => {
    const photoReviews = config.sections.photoReviews?.items || [];
    const matched = photoReviews.filter((r) =>
      r.productName ? product.name.includes(r.productName) || r.productName.includes(product.name) : false
    );
    return matched.length > 0 ? matched : photoReviews;
  }, [config.sections.photoReviews?.items, product.name]);

  const checkoutProduct = useMemo<ProductItem>(
    () => ({
      ...product,
      name: quantity > 1 ? `${product.name} (${quantity}개)` : product.name,
      price: totalPrice,
      originalPrice: product.originalPrice * quantity,
    }),
    [product, quantity, totalPrice]
  );

  const scrollToSection = (tab: 'detail' | 'delivery' | 'review', id: string) => {
    setActiveTab(tab);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* 상단 고정 헤더 */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link
            href="/#products"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 transition hover:text-slate-950"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">전체 상품</span>
          </Link>

          <Link href="/" className="inline-flex items-center justify-center" aria-label={config.brand.name}>
            {config.brand.logoUrl ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={config.brand.logoUrl}
                alt={config.brand.name}
                className="h-7 w-auto object-contain sm:h-8"
              />
            ) : (
              <span className="text-lg font-semibold tracking-tight text-slate-950">
                {config.brand.name}
              </span>
            )}
          </Link>

          <button
            type="button"
            disabled={product.inStock === false}
            onClick={() => setCheckoutOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white transition hover:opacity-90 disabled:bg-slate-300"
            style={product.inStock === false ? undefined : { backgroundColor: primary }}
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            <span>구매하기</span>
          </button>
        </div>
      </header>

      {/* 주문 완료 안내 토스트 */}
      {orderNotice && (
        <div className="mx-auto mt-4 max-w-6xl px-4 sm:px-6">
          <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{orderNotice}</span>
          </div>
        </div>
      )}

      {/* 브레드크럼 */}
      <div className="mx-auto max-w-6xl px-4 pt-5 text-xs text-slate-400 sm:px-6">
        <Link href="/" className="hover:text-slate-700">
          HOME
        </Link>
        <span className="mx-2">/</span>
        <Link href="/#products" className="hover:text-slate-700">
          SHOP
        </Link>
        {product.categoryTag && (
          <>
            <span className="mx-2">/</span>
            <span>{product.categoryTag}</span>
          </>
        )}
        <span className="mx-2">/</span>
        <span className="text-slate-700">{product.name}</span>
      </div>

      {/* 상단 판매 정보 영역 */}
      <section className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-12">
          {/* 왼쪽: 대표 이미지 + 썸네일 갤러리 */}
          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-3xl border border-slate-100 bg-slate-50">
              <div className="aspect-square w-full overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={selectedImage}
                  alt={product.name}
                  className="h-full w-full object-contain bg-white"
                />
              </div>
            </div>

            {galleryImages.length > 1 && (
              <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                {galleryImages.map((imgUrl, idx) => {
                  const isActive = selectedImage === imgUrl;
                  return (
                    <button
                      key={`${imgUrl}-${idx}`}
                      type="button"
                      onClick={() => setSelectedImage(imgUrl)}
                      className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 bg-white transition sm:h-20 sm:w-20 ${
                        isActive ? 'border-slate-900 shadow-sm' : 'border-slate-200 opacity-75 hover:opacity-100'
                      }`}
                      aria-label={`${product.name} 이미지 ${idx + 1}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={imgUrl} alt="" className="h-full w-full object-contain" />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 오른쪽: 제품명 / 가격 / 수량 / 구매 버튼 */}
          <div className="flex flex-col lg:col-span-6">
            <div className="flex flex-wrap items-center gap-2">
              {product.badge && (
                <span
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white"
                  style={{ backgroundColor: primary }}
                >
                  {product.badge}
                </span>
              )}
              {product.categoryTag && (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                  {product.categoryTag}
                </span>
              )}
            </div>

            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
              {product.name}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{product.summary}</p>
            {product.description && (
              <p className="mt-2 text-xs leading-relaxed text-slate-500">{product.description}</p>
            )}

            {/* 가격 영역 */}
            <div className="mt-6 border-y border-slate-200 py-5">
              {product.originalPrice > product.price && (
                <p className="text-sm text-slate-400 line-through">
                  정가 {product.originalPrice.toLocaleString()}원
                </p>
              )}
              <div className="mt-1 flex items-baseline gap-2.5">
                {discountRate > 0 && (
                  <span className="text-2xl font-bold text-rose-600 sm:text-3xl">{discountRate}%</span>
                )}
                <span className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
                  {product.price.toLocaleString()}원
                </span>
              </div>
            </div>

            {/* 혜택 & 배송 안내 */}
            <div className="mt-5 space-y-2.5 text-xs text-slate-600">
              <div className="flex items-center gap-2.5">
                <Truck className="h-4 w-4 shrink-0 text-slate-400" />
                <span>
                  배송비: <strong className="text-slate-900">3,000원</strong> (50,000원 이상 구매 시 무료배송)
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-4 w-4 shrink-0 text-slate-400" />
                <span>{config.brand.name} 공식 정품 · 안전한 포장 출고</span>
              </div>
              <div className="flex items-center gap-2.5">
                <RotateCcw className="h-4 w-4 shrink-0 text-slate-400" />
                <span>수령 후 7일 이내 교환/반품 접수 가능 (미개봉 기준)</span>
              </div>
            </div>

            {/* 수량 선택 */}
            <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-slate-700">수량 선택</span>
                <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="flex h-9 w-9 items-center justify-center text-slate-600 hover:bg-slate-50"
                    aria-label="수량 감소"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="min-w-[36px] text-center text-sm font-semibold text-slate-900">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                    className="flex h-9 w-9 items-center justify-center text-slate-600 hover:bg-slate-50"
                    aria-label="수량 증가"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-3">
                <span className="text-xs text-slate-500">
                  총 상품 금액 ({quantity}개){' '}
                  <span className="ml-1 font-medium text-emerald-700">
                    {isFreeShipping ? '무료배송' : '배송비 별도'}
                  </span>
                </span>
                <span className="text-xl font-bold text-slate-950">{totalPrice.toLocaleString()}원</span>
              </div>
            </div>

            {/* 구매 액션 버튼 */}
            <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                disabled={product.inStock === false}
                onClick={() => setCheckoutOpen(true)}
                className="flex-1 rounded-2xl py-4 text-sm font-semibold text-white shadow-sm transition hover:opacity-95 disabled:cursor-not-allowed disabled:bg-slate-300"
                style={product.inStock === false ? undefined : { backgroundColor: primary }}
              >
                {product.inStock === false ? '일시품절' : '바로 구매하기'}
              </button>
              {product.originUrl && (
                <a
                  href={product.originUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-slate-300 bg-white px-5 py-4 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  <span>공식몰 보기</span>
                  <ExternalLink className="h-4 w-4" />
                </a>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 상세 탭 네비게이션 */}
      <nav className="sticky top-16 z-20 border-y border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto grid max-w-4xl grid-cols-3 text-center text-xs font-semibold sm:text-sm">
          <button
            type="button"
            onClick={() => scrollToSection('detail', 'section-detail')}
            className={`border-b-2 py-4 transition ${
              activeTab === 'detail'
                ? 'border-slate-950 text-slate-950'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            상세정보
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('delivery', 'section-delivery')}
            className={`border-b-2 py-4 transition ${
              activeTab === 'delivery'
                ? 'border-slate-950 text-slate-950'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            배송/교환/반품
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('review', 'section-review')}
            className={`border-b-2 py-4 transition ${
              activeTab === 'review'
                ? 'border-slate-950 text-slate-950'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            구매 후기 ({matchingReviews.length})
          </button>
        </div>
      </nav>

      {/* 상세페이지 이미지 영역 (saynic.cafe24.com 원본 상세페이지) */}
      <section id="section-detail" className="mx-auto max-w-[860px] bg-white px-0 py-8 sm:px-4 sm:py-12">
        {detailImages.length > 0 ? (
          <div className="flex flex-col items-center">
            {detailImages.map((imgUrl, idx) => (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                key={`${imgUrl}-${idx}`}
                src={imgUrl}
                alt={`${product.name} 상세 이미지 ${idx + 1}`}
                loading={idx < 3 ? 'eager' : 'lazy'}
                className="block h-auto w-full max-w-full"
              />
            ))}
          </div>
        ) : (
          <div className="px-4 py-16 text-center text-sm text-slate-500">
            등록된 상세페이지 이미지가 없습니다.
          </div>
        )}
      </section>

      {/* 배송 / 교환 / 반품 안내 */}
      <section id="section-delivery" className="border-t border-slate-200 bg-slate-50/70 py-14">
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <h2 className="text-lg font-semibold text-slate-950 sm:text-xl">배송 / 교환 / 반품 안내</h2>
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-semibold text-slate-900">배송 안내</h3>
              <ul className="mt-3 space-y-1.5 text-xs leading-relaxed text-slate-600">
                <li>• 배송비: 기본 3,000원 (50,000원 이상 구매 시 무료배송)</li>
                <li>• 출고 일정: 평일 결제 완료 후 영업일 기준 1~3일 이내 순차 출고</li>
                <li>• 도서·산간 지역은 추가 배송비가 발생할 수 있습니다.</li>
              </ul>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-semibold text-slate-900">교환 / 반품 안내</h3>
              <ul className="mt-3 space-y-1.5 text-xs leading-relaxed text-slate-600">
                <li>• 상품 수령 후 7일 이내 고객센터를 통해 접수 가능합니다.</li>
                <li>• 단순 변심 반품 시 왕복 배송비가 고객 부담으로 발생합니다.</li>
                <li>• 제품 개봉 및 사용 흔적, 구성품 훼손 시 교환/반품이 제한될 수 있습니다.</li>
              </ul>
            </div>
          </div>
          {config.company.hours && (
            <p className="mt-4 text-xs text-slate-500">
              고객센터: {config.company.phone} · 운영시간: {config.company.hours}
            </p>
          )}
        </div>
      </section>

      {/* 구매 후기 섹션 */}
      <section id="section-review" className="border-t border-slate-200 bg-white py-14">
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <div className="flex items-end justify-between">
            <h2 className="text-lg font-semibold text-slate-950 sm:text-xl">구매 후기</h2>
            <Link href="/#photo-reviews" className="text-xs font-medium text-slate-500 hover:text-slate-900">
              전체 후기 보기 →
            </Link>
          </div>
          {matchingReviews.length > 0 ? (
            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {matchingReviews.slice(0, 4).map((review) => (
                <div key={review.id} className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900">{review.author}</span>
                    <div className="flex items-center gap-0.5 text-amber-500">
                      {Array.from({ length: review.rating || 5 }).map((_, i) => (
                        <Star key={i} className="h-3.5 w-3.5 fill-current" />
                      ))}
                    </div>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600">{review.content}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-6 text-sm text-slate-500">아직 등록된 후기가 없습니다.</p>
          )}
        </div>
      </section>

      {/* 다른 제품 추천 */}
      {relatedProducts.length > 0 && (
        <section className="border-t border-slate-200 bg-slate-50/70 py-14">
          <div className="mx-auto max-w-4xl px-4 sm:px-6">
            <h2 className="text-lg font-semibold text-slate-950 sm:text-xl">함께 많이 보는 세이닉 제품</h2>
            <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
              {relatedProducts.map((item) => (
                <Link
                  key={item.id}
                  href={`/products/${item.id}`}
                  className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-3 transition hover:shadow-md"
                >
                  <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-slate-100">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-[11px] text-slate-400">{item.categoryTag}</span>
                    <p className="mt-0.5 truncate text-sm font-semibold text-slate-900">{item.name}</p>
                    <p className="mt-1 text-sm font-bold text-slate-950">
                      {item.price.toLocaleString()}원
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 맨 위로 버튼 */}
      <button
        type="button"
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        className="fixed bottom-6 right-6 z-20 flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-lg transition hover:bg-slate-50"
        aria-label="맨 위로 이동"
      >
        <ChevronUp className="h-5 w-5" />
      </button>

      {/* 결제 모달 */}
      {checkoutOpen && (
        <CheckoutModal
          product={checkoutProduct}
          onClose={() => setCheckoutOpen(false)}
          brandName={config.brand.name}
          primaryColor={primary}
          onOrderSuccess={(result) => {
            setCheckoutOpen(false);
            setOrderNotice(
              `주문이 완료되었습니다! (주문번호: ${result.orderNumber} / 적립 포인트: ${result.earnedPoints.toLocaleString()}P)`
            );
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      )}
    </div>
  );
}

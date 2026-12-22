'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  Wrench,
  Sparkles,
  ShieldCheck,
  HeartHandshake,
  Star,
  ShoppingBag,
  ShoppingCart,
  Gift,
  ChevronDown,
  Phone,
  MapPin,
  Clock,
  ArrowRight,
  Award,
  X,
  Plus,
  Minus,
  Trash2,
  Search,
  UserCheck,
  LogOut,
} from 'lucide-react';
import { StoreConfig, ProductItem, StoreLayoutStyle, CustomerProfile } from '@/types/store';
import StorePopupModal from '@/components/store/StorePopupModal';
import PhotoReviewSection from '@/components/store/PhotoReviewSection';
import StoreBoardSection from '@/components/store/StoreBoardSection';
import StudioIndexBadge from '@/components/store/StudioIndexBadge';

const CheckoutModal = dynamic(() => import('@/components/store/CheckoutModal'), { ssr: false });
const MemberRegisterModal = dynamic(() => import('@/components/store/MemberRegisterModal'), {
  ssr: false,
});
const CustomerMyPageModal = dynamic(() => import('@/components/store/CustomerMyPageModal'), {
  ssr: false,
});

interface StorefrontStudioProps {
  initialConfig: StoreConfig;
  configOverride?: StoreConfig;
  studioDrawerOpen?: boolean;
  onToggleStudioDrawer?: () => void;
}

interface CartItem {
  product: ProductItem;
  quantity: number;
}

export default function StorefrontStudio({
  initialConfig,
  configOverride,
  studioDrawerOpen = false,
  onToggleStudioDrawer,
}: StorefrontStudioProps) {
  const config = configOverride ?? initialConfig;
  const drawerOpen = Boolean(onToggleStudioDrawer && studioDrawerOpen);
  const [selectedProduct, setSelectedProduct] = useState<ProductItem | null>(null);
  const [registerModalOpen, setRegisterModalOpen] = useState<boolean>(false);
  const [myPageModalOpen, setMyPageModalOpen] = useState<boolean>(false);
  const [myPageInitialView, setMyPageInitialView] = useState<'login' | 'forgot' | 'benefits' | 'password'>('login');
  const [customerSession, setCustomerSession] = useState<CustomerProfile | null>(null);
  const [openFaqId, setOpenFaqId] = useState<string | null>(
    initialConfig.sections.faq.items[0]?.id || null
  );

  useEffect(() => {
    fetch('/api/customer-auth', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (d?.authenticated && d?.customer) {
          setCustomerSession(d.customer as CustomerProfile);
        }
      })
      .catch(() => {});
  }, []);

  const openCustomerBenefitsOrRegister = () => {
    if (customerSession) {
      setMyPageInitialView('benefits');
      setMyPageModalOpen(true);
    } else {
      setRegisterModalOpen(true);
    }
  };

  const openCustomerLoginOrMyPage = () => {
    setMyPageInitialView(customerSession ? 'benefits' : 'login');
    setMyPageModalOpen(true);
  };

  const handleCustomerLogout = async () => {
    try {
      await fetch('/api/customer-auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'logout' }),
      });
    } catch {}
    setCustomerSession(null);
    setCartToast('로그아웃되었습니다.');
    setTimeout(() => setCartToast(null), 2500);
  };

  const renderAuthHeaderButtons = (
    variant: 'minimal' | 'beauty' | 'classic' | 'editorial' | 'showroom'
  ) => {
    const shapeCls = variant === 'classic' ? 'rounded-lg' : 'rounded-full';
    const outlineCls =
      variant === 'editorial'
        ? 'border border-stone-400 text-stone-800 hover:bg-stone-200/60'
        : variant === 'beauty'
          ? 'border border-stone-300 bg-white text-slate-800 hover:bg-stone-50'
          : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50';
    const solidCls =
      variant === 'editorial'
        ? 'bg-stone-900 text-[#F6F3EC] hover:bg-stone-800'
        : 'bg-slate-900 text-white hover:bg-slate-800';

    if (customerSession) {
      return (
        <>
          <button
            type="button"
            onClick={() => {
              setMyPageInitialView('benefits');
              setMyPageModalOpen(true);
            }}
            className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap px-2.5 py-1.5 text-xs font-semibold ${shapeCls} ${outlineCls}`}
          >
            <UserCheck className="h-3.5 w-3.5 shrink-0 text-blue-600" />
            <span>
              {customerSession.name}님 ({Number(customerSession.points || 0).toLocaleString()}P)
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMyPageInitialView('password');
              setMyPageModalOpen(true);
            }}
            className={`hidden whitespace-nowrap px-2.5 py-1.5 text-xs font-medium sm:inline-block ${shapeCls} ${outlineCls}`}
          >
            정보수정
          </button>
          <button
            type="button"
            onClick={handleCustomerLogout}
            className={`hidden items-center gap-1 whitespace-nowrap px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:text-rose-600 sm:inline-flex ${shapeCls} ${outlineCls}`}
            title="로그아웃"
          >
            <LogOut className="h-3 w-3 shrink-0" />
            <span>로그아웃</span>
          </button>
        </>
      );
    }

    return (
      <>
        <button
          type="button"
          onClick={openCustomerLoginOrMyPage}
          className={`inline-flex shrink-0 items-center whitespace-nowrap px-3 py-1.5 text-xs font-semibold ${shapeCls} ${outlineCls}`}
        >
          로그인
        </button>
        <button
          type="button"
          onClick={openCustomerBenefitsOrRegister}
          className={`inline-flex shrink-0 items-center whitespace-nowrap px-3 py-1.5 text-xs font-bold shadow-2xs ${shapeCls} ${solidCls}`}
        >
          회원가입
        </button>
      </>
    );
  };

  // 카테고리 탭 & 정렬 · 검색 · 품절제외 상태
  const [activeCategoryTag, setActiveCategoryTag] = useState<string>('전체');
  const [sortBy, setSortBy] = useState<'recommended' | 'priceAsc' | 'discountDesc'>('recommended');
  const [productSearchQuery, setProductSearchQuery] = useState('');
  const [onlyInStock, setOnlyInStock] = useState(false);

  // 장바구니 & 스포트라이트 하이라이트 상태
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartCheckout, setIsCartCheckout] = useState(false);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [cartToast, setCartToast] = useState<string | null>(null);
  const [spotlightInfo, setSpotlightInfo] = useState<{
    indexCode?: string;
    label: string;
    previewValue?: string;
  } | null>(null);
  const [showIndexGuides, setShowIndexGuides] = useState<boolean>(true);
  const spotlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showIndexBadge = drawerOpen && showIndexGuides;

  useEffect(() => {
    const applySpotlightAndScroll = (detail: {
      targetId: string;
      fallbackId?: string;
      indexCode?: string;
      label: string;
      previewValue?: string;
      forceScroll?: boolean;
    }) => {
      const el =
        document.getElementById(detail.targetId) ||
        (detail.fallbackId ? document.getElementById(detail.fallbackId) : null);
      if (!el) return false;

      document
        .querySelectorAll('[data-studio-spotlight="true"]')
        .forEach((node) => node.removeAttribute('data-studio-spotlight'));

      el.setAttribute('data-studio-spotlight', 'true');
      setSpotlightInfo({
        indexCode: detail.indexCode,
        label: detail.label || '선택 영역',
        previewValue: detail.previewValue,
      });

      if (spotlightTimerRef.current) clearTimeout(spotlightTimerRef.current);
      spotlightTimerRef.current = setTimeout(() => {
        el.removeAttribute('data-studio-spotlight');
        setSpotlightInfo(null);
      }, 2600);

      if (
        detail.targetId === 'top-header' ||
        detail.targetId === 'top-nav' ||
        detail.targetId.startsWith('field-brand-') ||
        detail.targetId.startsWith('field-nav-')
      ) {
        if (detail.forceScroll || window.scrollY > 36) {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        return true;
      }

      const headerEl = document.getElementById('top-header');
      const headerH = headerEl ? headerEl.getBoundingClientRect().height : 72;
      const safeTop = headerH + 84;
      const safeBottom = window.innerHeight - 90;
      const rect = el.getBoundingClientRect();

      if (detail.forceScroll || rect.top < safeTop || rect.top > safeBottom) {
        window.scrollTo({
          top: Math.max(0, window.scrollY + rect.top - safeTop),
          behavior: 'smooth',
        });
      }
      return true;
    };

    const handleFocusSection = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          targetId: string;
          fallbackId?: string;
          indexCode?: string;
          label: string;
          previewValue?: string;
          forceScroll?: boolean;
          openFaqId?: string;
          resetProductFilter?: boolean;
        }>
      ).detail;
      if (!detail?.targetId) return;

      if (detail.openFaqId) {
        setOpenFaqId(detail.openFaqId);
      }
      if (detail.resetProductFilter) {
        setActiveCategoryTag('전체');
      }

      if (!applySpotlightAndScroll(detail)) {
        setTimeout(() => {
          applySpotlightAndScroll(detail);
        }, 75);
      }
    };

    const handleToggleIndexGuides = (event: Event) => {
      const show = Boolean((event as CustomEvent<{ show?: boolean }>).detail?.show);
      setShowIndexGuides(show);
    };

    window.addEventListener('gadoory:focus-section', handleFocusSection);
    window.addEventListener('gadoory:toggle-index-guides', handleToggleIndexGuides);
    return () => {
      window.removeEventListener('gadoory:focus-section', handleFocusSection);
      window.removeEventListener('gadoory:toggle-index-guides', handleToggleIndexGuides);
      if (spotlightTimerRef.current) clearTimeout(spotlightTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const isMobile = window.innerWidth < 768;
    fetch('/api/stats', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventType: 'visit',
        deviceType: isMobile ? 'mobile' : 'desktop',
      }),
    }).catch(() => { });

    try {
      const saved = localStorage.getItem('gadoory_cart_v1');
      if (saved) {
        const parsed = JSON.parse(saved) as CartItem[];
        if (Array.isArray(parsed)) setCart(parsed);
      }
    } catch { }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('gadoory_cart_v1', JSON.stringify(cart));
    } catch { }
  }, [cart]);

  useEffect(() => {
    const redirectFromTail = () => {
      const tail = window.location.search + window.location.hash;
      const matched = tail.match(/\/(admin01|crm-center|admin1234)(\/[a-zA-Z0-9_-]*)?$/);
      if (matched) {
        window.location.replace(matched[0]);
      }
    };
    redirectFromTail();
    window.addEventListener('hashchange', redirectFromTail);
    return () => window.removeEventListener('hashchange', redirectFromTail);
  }, []);

  // 업종 스킨이 바뀌면 선택된 카테고리 탭 초기화
  const categoryTags = useMemo(() => {
    const unique = Array.from(
      new Set(
        config.products
          .map((p) => (p.categoryTag || '').trim())
          .filter(Boolean)
      )
    );
    return ['전체', ...unique];
  }, [config.products]);

  useEffect(() => {
    if (!categoryTags.includes(activeCategoryTag)) {
      setActiveCategoryTag('전체');
    }
  }, [categoryTags, activeCategoryTag]);

  const filteredProducts = useMemo(() => {
    let list =
      activeCategoryTag === '전체'
        ? [...config.products]
        : config.products.filter((p) => (p.categoryTag || '').trim() === activeCategoryTag);

    if (onlyInStock) {
      list = list.filter((p) => p.inStock !== false);
    }

    const q = productSearchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter((p) =>
        [p.name, p.summary, p.description, p.categoryTag, p.badge].some((field) =>
          String(field || '').toLowerCase().includes(q)
        )
      );
    }

    if (sortBy === 'priceAsc') {
      list.sort((a, b) => a.price - b.price);
    } else if (sortBy === 'discountDesc') {
      const getRate = (p: ProductItem) =>
        p.originalPrice > p.price ? (p.originalPrice - p.price) / p.originalPrice : 0;
      list.sort((a, b) => getRate(b) - getRate(a));
    }
    return list;
  }, [config.products, activeCategoryTag, onlyInStock, productSearchQuery, sortBy]);

  const totalCartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const totalCartAmount = useMemo(
    () => cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0),
    [cart]
  );

  const totalCartOriginal = useMemo(
    () =>
      cart.reduce(
        (sum, item) =>
          sum + Math.max(item.product.originalPrice, item.product.price) * item.quantity,
        0
      ),
    [cart]
  );

  const handleAddToCart = (prod: ProductItem) => {
    if (prod.inStock === false) {
      setCartToast('현재 일시 품절된 상품입니다.');
      setTimeout(() => setCartToast(null), 2200);
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product.id === prod.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [...prev, { product: prod, quantity: 1 }];
    });
    setCartToast(`🛒 [${prod.name}] 장바구니에 담겼습니다.`);
    setTimeout(() => setCartToast(null), 2400);
  };

  const handleUpdateCartQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.product.id === productId
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleCheckoutCart = () => {
    if (cart.length === 0) return;
    if (cart.length === 1 && cart[0].quantity === 1) {
      setCartDrawerOpen(false);
      handleOpenProductCheckout(cart[0].product, true);
      return;
    }

    const first = cart[0].product;
    const summaryName =
      cart.length === 1
        ? `${first.name} (${cart[0].quantity}개)`
        : `${first.name} 외 ${cart.length - 1}건 (총 ${totalCartCount}개)`;

    const bundleProduct: ProductItem = {
      id: first.id,
      badge: '장바구니 묶음',
      name: summaryName,
      summary: cart.map((i) => `${i.product.name} × ${i.quantity}`).join(', '),
      description: '장바구니에 담은 상품 묶음 주문입니다.',
      originalPrice: totalCartOriginal,
      price: totalCartAmount,
      imageUrl: first.imageUrl,
      inStock: true,
    };

    setCartDrawerOpen(false);
    handleOpenProductCheckout(bundleProduct, true);
  };

  const handleOpenProductCheckout = (prod: ProductItem, fromCart = false) => {
    if (prod.inStock === false) {
      setCartToast('현재 일시 품절된 상품입니다.');
      setTimeout(() => setCartToast(null), 2200);
      return;
    }
    setIsCartCheckout(fromCart);
    setSelectedProduct(prod);
    fetch('/api/stats', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventType: 'product_click',
        productId: prod.id,
      }),
    }).catch(() => { });
  };

  const primary = config.brand.primaryColor || '#0f766e';
  const layoutStyle: StoreLayoutStyle = config.brand.layoutStyle || 'showroom';
  const photoReviewsEnabled = config.sections.photoReviews?.enabled !== false;
  const communityEnabled = config.sections.community?.enabled !== false;

  const navProductsLabel =
    config.brand.navLabels?.products ||
    (layoutStyle === 'minimal' ? 'SHOP' : layoutStyle === 'editorial' ? 'COLLECTION' : '쇼핑몰');
  const navUspLabel =
    config.brand.navLabels?.usp ||
    (layoutStyle === 'minimal' ? 'FEATURES' : layoutStyle === 'editorial' ? 'SIGNATURE' : '브랜드 특징');
  const navAboutLabel =
    config.brand.navLabels?.about ||
    (layoutStyle === 'minimal' ? 'ABOUT' : layoutStyle === 'editorial' ? 'OUR STORY' : '회사 소개');
  const navPhotoLabel =
    config.brand.navLabels?.photoReviews ||
    (layoutStyle === 'minimal' ? 'PHOTO REVIEW' : layoutStyle === 'editorial' ? 'PHOTO' : '포토리뷰');
  const navCommunityLabel =
    config.brand.navLabels?.community ||
    (layoutStyle === 'minimal' ? 'COMMUNITY' : layoutStyle === 'editorial' ? 'LOUNGE' : '커뮤니티');

  const productSectionBadge =
    config.brand.productSectionBadge ??
    (layoutStyle === 'editorial'
      ? 'CURATED OBJECTS'
      : layoutStyle === 'minimal'
        ? 'CURATED COLLECTION'
        : layoutStyle === 'showroom'
          ? 'FLAGSHIP SHOWROOM'
          : 'BEST LINEUP');
  const productSectionTitle =
    config.brand.productSectionTitle || `${config.brand.name} 대표 베스트 라인업`;
  const productSectionSubtitle = config.brand.productSectionSubtitle ?? config.brand.slogan;

  const getProductNumber = (productId: string, fallbackIndex: number) => {
    const idx = config.products.findIndex((p) => p.id === productId);
    return idx >= 0 ? idx + 1 : fallbackIndex + 1;
  };

  // 페이지 세부 섹션 순서(쇼핑몰 -> 브랜드섹션 -> 회사소개 -> 포토리뷰 -> 커뮤니티)와 100% 일치하는 상단 메뉴바
  const renderHeaderNav = (navClassName: string, linkClassName: string) => {
    const itemCls = `${linkClassName} shrink-0 whitespace-nowrap`;
    return (
      <nav id="top-nav" className={`${navClassName} shrink-0 whitespace-nowrap`}>
        <StudioIndexBadge
          show={showIndexBadge}
          code="1-2"
          label="상단 메뉴바"
          sectionFilter="hero"
          editorAnchorId="editor-1-2"
        />
        <a id="field-nav-products" href="#products" className={itemCls}>
          {navProductsLabel}
        </a>
        {config.sections.usp.enabled && (
          <a id="field-nav-usp" href="#usp" className={itemCls}>
            {navUspLabel}
          </a>
        )}
        {config.sections.about.enabled && (
          <a id="field-nav-about" href="#about" className={itemCls}>
            {navAboutLabel}
          </a>
        )}
        {photoReviewsEnabled && (
          <a id="field-nav-photoreviews" href="#photo-reviews" className={itemCls}>
            {navPhotoLabel}
          </a>
        )}
        {communityEnabled && (
          <a id="field-nav-community" href="#board" className={itemCls}>
            {navCommunityLabel}
          </a>
        )}
      </nav>
    );
  };

  const renderUspIcon = (iconName: string) => {
    switch (iconName) {
      case 'ShieldCheck':
        return <ShieldCheck className="h-6 w-6" />;
      case 'HeartHandshake':
        return <HeartHandshake className="h-6 w-6" />;
      default:
        return <Sparkles className="h-6 w-6" />;
    }
  };

  const renderProductFilterBar = () => (
    <>
      <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {categoryTags.map((tag) => {
            const active = activeCategoryTag === tag;
            return (
              <button
                key={tag}
                type="button"
                onClick={() => setActiveCategoryTag(tag)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'text-white shadow-xs'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
                style={active ? { backgroundColor: primary } : undefined}
              >
                {tag}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={productSearchQuery}
              onChange={(e) => setProductSearchQuery(e.target.value)}
              placeholder="상품명, 설명, 키워드 검색..."
              className="w-44 rounded-xl border border-slate-200 bg-white py-1.5 pl-8 pr-7 text-xs text-slate-700 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none sm:w-52"
            />
            {productSearchQuery && (
              <button
                type="button"
                onClick={() => setProductSearchQuery('')}
                aria-label="검색어 지우기"
                className="absolute right-2 rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setOnlyInStock((v) => !v)}
            className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
              onlyInStock
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            품절 제외
          </button>

          <span className="text-slate-400">{filteredProducts.length}개 상품</span>
          <select
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as 'recommended' | 'priceAsc' | 'discountDesc')
            }
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:outline-none"
          >
            <option value="recommended">추천순</option>
            <option value="priceAsc">낮은가격순</option>
            <option value="discountDesc">할인율순</option>
          </select>
        </div>
      </div>

      {config.products.length > 0 && filteredProducts.length === 0 && (
        <div className="mb-8 rounded-3xl border border-slate-200 bg-white/80 p-10 text-center">
          <p className="text-sm font-bold text-slate-800">
            검색 · 필터 조건에 맞는 상품이 없습니다.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            다른 검색어를 입력하시거나 필터를 초기화해 전체 상품을 둘러보세요.
          </p>
          <button
            type="button"
            onClick={() => {
              setActiveCategoryTag('전체');
              setProductSearchQuery('');
              setOnlyInStock(false);
              setSortBy('recommended');
            }}
            className="mt-4 rounded-xl px-4 py-2 text-xs font-semibold text-white transition hover:opacity-95"
            style={{ backgroundColor: primary }}
          >
            전체 상품 다시 보기
          </button>
        </div>
      )}
    </>
  );

  const pageWrapperClass =
    layoutStyle === 'editorial'
      ? 'min-h-screen bg-[#F6F3EC] text-[#231F20]'
      : layoutStyle === 'showroom'
        ? 'min-h-screen bg-[#F5F7FA] text-slate-900'
        : layoutStyle === 'beauty'
          ? 'min-h-screen bg-[#FAF9F6] text-slate-900'
          : 'min-h-screen bg-white text-slate-900';

  return (
    <div className={pageWrapperClass}>
      {/* 장바구니 추가 토스트 */}
      {cartToast && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900 px-5 py-3 text-xs font-medium text-white shadow-xl">
          {cartToast}
        </div>
      )}

      {/* 현재 편집 중인 영역 실시간 위치 안내 HUD */}
      {drawerOpen && spotlightInfo && (
        <div className="pointer-events-none fixed left-4 top-20 z-50 flex max-w-md items-center gap-2.5 rounded-2xl bg-slate-950/95 px-4 py-2.5 text-xs text-white shadow-2xl ring-2 ring-amber-400">
          <span className="h-2.5 w-2.5 shrink-0 animate-ping rounded-full bg-amber-400" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 font-extrabold text-amber-300">
              {spotlightInfo.indexCode && (
                <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950">
                  {spotlightInfo.indexCode}
                </span>
              )}
              <span className="truncate">{spotlightInfo.label} 수정 중</span>
            </div>
            {spotlightInfo.previewValue !== undefined && (
              <p className="mt-0.5 truncate text-[11px] font-medium text-white">
                {spotlightInfo.previewValue
                  ? `“${spotlightInfo.previewValue}”`
                  : '(빈칸 · 입력 대기 중)'}
              </p>
            )}
          </div>
        </div>
      )}

      <div className={`transition-all duration-300 ${drawerOpen ? 'lg:mr-[490px]' : ''}`}>
        {/* ========================================================================
            [디자인 B: minimal] 컨템포러리 패션·리빙 룩북형 (4열 3:4 화보)
           ======================================================================== */}
        {layoutStyle === 'minimal' && (
          <>
            <header
              id="top-header"
              className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md"
            >
              <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
                {renderHeaderNav(
                  'hidden items-center gap-3.5 text-xs font-medium tracking-wide text-slate-600 md:flex xl:gap-5',
                  'hover:text-slate-950'
                )}

                <div className="flex min-w-0 flex-col items-center text-center">
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    <StudioIndexBadge
                      show={showIndexBadge}
                      code="1-1"
                      label="브랜드 간판"
                      sectionFilter="hero"
                      editorAnchorId="editor-1-1"
                    />
                    <a
                      href="#"
                      id="field-brand-name"
                      className="inline-flex items-center justify-center truncate text-lg font-semibold tracking-tight text-slate-950 sm:text-xl"
                      aria-label={config.brand.name}
                    >
                      {config.brand.logoUrl ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={config.brand.logoUrl}
                          alt={config.brand.name}
                          className="h-7 w-auto object-contain sm:h-8"
                        />
                      ) : (
                        config.brand.name
                      )}
                    </a>
                    {!config.brand.logoUrl && config.brand.category && (
                      <span
                        id="field-brand-category"
                        className="shrink-0 whitespace-nowrap rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600"
                      >
                        {config.brand.category}
                      </span>
                    )}
                  </div>
                  {!config.brand.logoUrl && config.brand.slogan && (
                    <span
                      id="field-brand-slogan"
                      className="mt-0.5 max-w-[260px] truncate text-[11px] text-slate-500 sm:max-w-sm"
                    >
                      {config.brand.slogan}
                    </span>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
                  {renderAuthHeaderButtons('minimal')}
                  <button
                    type="button"
                    onClick={() => setCartDrawerOpen(true)}
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                  >
                    <ShoppingCart className="h-3.5 w-3.5 shrink-0" />
                    <span>BAG ({totalCartCount})</span>
                  </button>
                  {onToggleStudioDrawer && (
                    <>
                      <Link
                        href="/admin01"
                        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        스토어 관리실
                      </Link>
                      <button
                        type="button"
                        onClick={onToggleStudioDrawer}
                        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950"
                      >
                        <Wrench className="h-3 w-3 shrink-0" />
                        <span>{drawerOpen ? '셋업 접기' : '셋업'}</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            </header>

            {/* 1-3. 미니멀 룩북 와이드 스플릿 히어로 */}
            <section id="hero" className="border-b border-slate-200 bg-white">
              <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:py-14">
                <div className="lg:col-span-5">
                  <div className="mb-2">
                    <StudioIndexBadge
                      show={showIndexBadge}
                      code="1-3"
                      label="히어로 배너"
                      sectionFilter="hero"
                      editorAnchorId="editor-1-3"
                    />
                  </div>
                  <span
                    id="field-hero-badge"
                    className="inline-block rounded-full px-3 py-1 text-[11px] font-medium text-white"
                    style={{ backgroundColor: primary }}
                  >
                    {config.brand.heroBadge}
                  </span>
                  <h1
                    id="field-hero-title"
                    className="mt-4 whitespace-pre-line text-3xl font-semibold leading-tight tracking-tight text-slate-950 sm:text-4xl"
                  >
                    {config.brand.heroTitle}
                  </h1>
                  <p
                    id="field-hero-subtitle"
                    className="mt-4 whitespace-pre-line text-sm leading-relaxed text-slate-600"
                  >
                    {config.brand.heroSubtitle}
                  </p>
                  <div className="mt-7 flex flex-wrap gap-2.5">
                    <a
                      id="field-hero-cta"
                      href="#products"
                      className="inline-flex items-center gap-2 rounded-full px-7 py-3 text-xs font-semibold text-white transition hover:opacity-90 sm:text-sm"
                      style={{ backgroundColor: primary }}
                    >
                      {config.brand.ctaText}
                      <ArrowRight className="h-4 w-4" />
                    </a>
                    <button
                      type="button"
                      onClick={() => setRegisterModalOpen(true)}
                      className="rounded-full border border-slate-300 px-6 py-3 text-xs font-medium text-slate-800 hover:bg-slate-50 sm:text-sm"
                    >
                      단골 쿠폰 받기
                    </button>
                  </div>
                </div>

                <div
                  id="field-hero-image"
                  className="overflow-hidden rounded-3xl bg-slate-100 lg:col-span-7"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={config.brand.heroImage}
                    alt={config.brand.name}
                    className="aspect-[16/10] w-full object-cover"
                  />
                </div>
              </div>
            </section>

            {/* 2. 쇼핑몰 진열대 */}
            <section id="products" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-18">
              <div
                id="products-heading"
                className="mb-6 flex flex-col justify-between gap-2 sm:flex-row sm:items-end"
              >
                <div>
                  <div className="mb-1.5">
                    <StudioIndexBadge
                      show={showIndexBadge}
                      code="2-1"
                      label="쇼핑몰 진열대 제목"
                      sectionFilter="shop"
                      editorAnchorId="editor-2-1"
                    />
                  </div>
                  {productSectionBadge ? (
                    <span
                      id="field-product-badge"
                      className="inline-block text-[11px] font-medium uppercase tracking-widest text-slate-400"
                    >
                      {productSectionBadge}
                    </span>
                  ) : showIndexBadge ? (
                    <span
                      id="field-product-badge"
                      className="inline-block rounded border border-dashed border-amber-400 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800"
                    >
                      [2-1] 진열대 상단 배지 (비어있음)
                    </span>
                  ) : null}
                  <h2
                    id="field-product-title"
                    className="mt-1 text-2xl font-semibold text-slate-950 sm:text-3xl"
                  >
                    {productSectionTitle}
                  </h2>
                </div>
                {productSectionSubtitle && (
                  <p id="field-product-subtitle" className="text-xs text-slate-500">
                    {productSectionSubtitle}
                  </p>
                )}
              </div>

              {renderProductFilterBar()}

              <div
                className={
                  filteredProducts.length === 2
                    ? 'mx-auto grid max-w-4xl grid-cols-1 gap-8 sm:grid-cols-2'
                    : filteredProducts.length === 3
                      ? 'grid grid-cols-1 gap-6 sm:grid-cols-3'
                      : 'grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4'
                }
              >
                {filteredProducts.map((prod, idx) => {
                  const prodNo = getProductNumber(prod.id, idx);
                  const discountRate =
                    prod.originalPrice > prod.price
                      ? Math.round(((prod.originalPrice - prod.price) / prod.originalPrice) * 100)
                      : 0;
                  return (
                    <div
                      key={prod.id}
                      id={`product-card-${prod.id}`}
                      className="group flex flex-col"
                    >
                      <Link
                        href={`/products/${prod.id}`}
                        className="relative block aspect-square overflow-hidden rounded-2xl bg-slate-100"
                        aria-label={`${prod.name} 상세페이지 보기`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={prod.imageUrl}
                          alt={prod.name}
                          className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                        />
                        <div className="absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
                          <StudioIndexBadge
                            show={showIndexBadge}
                            code={`2-2 #${prodNo}`}
                            label={`제품 #${prodNo}`}
                            sectionFilter="shop"
                            editorAnchorId={`editor-prod-${prod.id}`}
                          />
                          {prod.badge && (
                            <span
                              id={`product-badge-${prod.id}`}
                              className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold text-white"
                              style={{ backgroundColor: primary }}
                            >
                              {prod.badge}
                            </span>
                          )}
                        </div>
                      </Link>

                      <div className="mt-3 flex flex-1 flex-col">
                        <span
                          id={`product-cat-${prod.id}`}
                          className="w-fit text-[11px] text-slate-400"
                        >
                          {prod.categoryTag || config.brand.category}
                        </span>
                        <h3
                          id={`product-name-${prod.id}`}
                          className="mt-0.5 line-clamp-1 text-sm font-semibold text-slate-900"
                        >
                          <Link href={`/products/${prod.id}`} className="hover:underline">
                            {prod.name}
                          </Link>
                        </h3>
                        <p
                          id={`product-summary-${prod.id}`}
                          className="mt-1 line-clamp-1 text-xs font-medium text-slate-600"
                        >
                          {prod.summary}
                        </p>
                        {prod.description && (
                          <p
                            id={`product-desc-${prod.id}`}
                            className="mt-0.5 line-clamp-2 text-[11px] text-slate-400"
                          >
                            {prod.description}
                          </p>
                        )}

                        <div
                          id={`product-price-${prod.id}`}
                          className="mt-2 flex items-baseline gap-1.5"
                        >
                          {discountRate > 0 && (
                            <span className="text-xs font-semibold text-rose-600">
                              {discountRate}%
                            </span>
                          )}
                          <span className="text-sm font-semibold text-slate-950">
                            {prod.price.toLocaleString()}원
                          </span>
                          {prod.originalPrice > prod.price && (
                            <span className="text-[11px] text-slate-400 line-through">
                              {prod.originalPrice.toLocaleString()}
                            </span>
                          )}
                        </div>

                        <div className="mt-3 grid grid-cols-2 gap-1.5 pt-1">
                          <button
                            type="button"
                            disabled={prod.inStock === false}
                            onClick={() => handleAddToCart(prod)}
                            className="rounded-xl border border-slate-200 bg-white py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            {prod.inStock === false ? '일시품절' : '장바구니'}
                          </button>
                          <button
                            type="button"
                            disabled={prod.inStock === false}
                            onClick={() => handleOpenProductCheckout(prod)}
                            className="rounded-xl py-2 text-xs font-semibold text-white transition hover:opacity-95 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
                            style={prod.inStock === false ? undefined : { backgroundColor: primary }}
                          >
                            {prod.inStock === false ? '품절' : '바로구매'}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {/* ========================================================================
            [디자인 C: beauty] 소프트 아이보리 정사각 쇼케이스형
           ======================================================================== */}
        {layoutStyle === 'beauty' && (
          <>
            <header
              id="top-header"
              className="sticky top-0 z-30 border-b border-stone-200/80 bg-[#FAF9F6]/95 backdrop-blur-md"
            >
              <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
                <div className="flex min-w-0 items-center gap-2.5">
                  <StudioIndexBadge
                    show={showIndexBadge}
                    code="1-1"
                    label="브랜드 간판"
                    sectionFilter="hero"
                    editorAnchorId="editor-1-1"
                  />
                  <a href="#" className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                      style={{ backgroundColor: primary }}
                    >
                      {config.brand.name.slice(0, 1)}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          id="field-brand-name"
                          className="truncate text-base font-semibold tracking-tight text-slate-900 sm:text-lg"
                        >
                          {config.brand.name}
                        </span>
                        {config.brand.category && (
                          <span
                            id="field-brand-category"
                            className="shrink-0 whitespace-nowrap rounded-full bg-stone-200/80 px-2 py-0.5 text-[10px] font-medium text-slate-600"
                          >
                            {config.brand.category}
                          </span>
                        )}
                      </div>
                      {config.brand.slogan && (
                        <span
                          id="field-brand-slogan"
                          className="block truncate text-[11px] text-slate-500"
                        >
                          {config.brand.slogan}
                        </span>
                      )}
                    </div>
                  </a>
                </div>

                {renderHeaderNav(
                  'hidden items-center gap-3.5 text-xs font-medium text-slate-600 md:flex xl:gap-5',
                  'hover:text-slate-950'
                )}

                <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => setCartDrawerOpen(true)}
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-stone-50"
                  >
                    <ShoppingCart className="h-3.5 w-3.5 shrink-0" />
                    <span>{totalCartCount}</span>
                  </button>
                  {renderAuthHeaderButtons('beauty')}
                  {onToggleStudioDrawer && (
                    <>
                      <Link
                        href="/admin01"
                        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        스토어 관리실
                      </Link>
                      <button
                        type="button"
                        onClick={onToggleStudioDrawer}
                        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950"
                      >
                        <Wrench className="h-3 w-3 shrink-0" />
                        <span>{drawerOpen ? '셋업 접기' : '셋업'}</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            </header>

            <section id="hero" className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 sm:pt-8">
              <div
                id="field-hero-image"
                className="relative overflow-hidden rounded-[2rem] bg-stone-800 text-white shadow-sm"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={config.brand.heroImage}
                  alt={config.brand.name}
                  className="h-[340px] w-full object-cover sm:h-[420px]"
                />
                <div
                  className="absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(90deg, rgba(28, 35, 33, 0.82) 0%, rgba(28, 35, 33, 0.45) 55%, rgba(28, 35, 33, 0.1) 100%)',
                  }}
                />
                <div className="absolute inset-0 flex flex-col justify-center px-6 sm:px-14">
                  <div className="mb-2">
                    <StudioIndexBadge
                      show={showIndexBadge}
                      code="1-3"
                      label="히어로 배너"
                      sectionFilter="hero"
                      editorAnchorId="editor-1-3"
                    />
                  </div>
                  <span
                    id="field-hero-badge"
                    className="w-fit rounded-full px-3.5 py-1 text-[11px] font-medium text-white"
                    style={{ backgroundColor: primary }}
                  >
                    {config.brand.heroBadge}
                  </span>
                  <h1
                    id="field-hero-title"
                    className="mt-4 max-w-lg whitespace-pre-line text-2xl font-semibold leading-snug sm:text-4xl"
                  >
                    {config.brand.heroTitle}
                  </h1>
                  <p
                    id="field-hero-subtitle"
                    className="mt-3 max-w-md whitespace-pre-line text-xs leading-relaxed text-stone-100 sm:text-sm"
                  >
                    {config.brand.heroSubtitle}
                  </p>
                  <div className="mt-6 flex flex-wrap gap-2.5">
                    <a
                      id="field-hero-cta"
                      href="#products"
                      className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-xs font-semibold text-slate-900 shadow-md hover:bg-stone-100 sm:text-sm"
                    >
                      {config.brand.ctaText}
                      <ArrowRight className="h-4 w-4" />
                    </a>
                  </div>
                </div>
              </div>
            </section>

            <section id="products" className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
              <div id="products-heading" className="mb-6 text-center">
                <div className="mb-1.5 flex justify-center">
                  <StudioIndexBadge
                    show={showIndexBadge}
                    code="2-1"
                    label="쇼핑몰 진열대 제목"
                    sectionFilter="shop"
                    editorAnchorId="editor-2-1"
                  />
                </div>
                {productSectionBadge ? (
                  <span
                    id="field-product-badge"
                    className="inline-block text-xs font-semibold uppercase tracking-widest"
                    style={{ color: primary }}
                  >
                    {productSectionBadge}
                  </span>
                ) : showIndexBadge ? (
                  <span
                    id="field-product-badge"
                    className="inline-block rounded border border-dashed border-amber-400 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800"
                  >
                    [2-1] 진열대 상단 배지 (비어있음)
                  </span>
                ) : null}
                <h2
                  id="field-product-title"
                  className="mt-1.5 text-2xl font-semibold text-slate-900 sm:text-3xl"
                >
                  {productSectionTitle}
                </h2>
                {productSectionSubtitle && (
                  <p id="field-product-subtitle" className="mt-1.5 text-xs text-slate-500">
                    {productSectionSubtitle}
                  </p>
                )}
              </div>

              {renderProductFilterBar()}

              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                {filteredProducts.map((prod, idx) => {
                  const prodNo = getProductNumber(prod.id, idx);
                  const discountRate =
                    prod.originalPrice > prod.price
                      ? Math.round(((prod.originalPrice - prod.price) / prod.originalPrice) * 100)
                      : 0;
                  return (
                    <div
                      key={prod.id}
                      id={`product-card-${prod.id}`}
                      className="group flex flex-col overflow-hidden rounded-3xl border border-stone-200/90 bg-white p-4 shadow-xs transition hover:shadow-lg"
                    >
                      <div className="relative aspect-square overflow-hidden rounded-2xl bg-stone-100">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={prod.imageUrl}
                          alt={prod.name}
                          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                        />
                        <div className="absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
                          <StudioIndexBadge
                            show={showIndexBadge}
                            code={`2-2 #${prodNo}`}
                            label={`제품 #${prodNo}`}
                            sectionFilter="shop"
                            editorAnchorId={`editor-prod-${prod.id}`}
                          />
                          {prod.badge && (
                            <span
                              id={`product-badge-${prod.id}`}
                              className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold text-white"
                              style={{ backgroundColor: primary }}
                            >
                              {prod.badge}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-4 flex flex-1 flex-col">
                        <span
                          id={`product-cat-${prod.id}`}
                          className="w-fit text-[11px] font-medium text-stone-400"
                        >
                          {prod.categoryTag || config.brand.category}
                        </span>
                        <h3
                          id={`product-name-${prod.id}`}
                          className="mt-1 line-clamp-1 text-sm font-semibold text-slate-900"
                        >
                          {prod.name}
                        </h3>
                        <p
                          id={`product-summary-${prod.id}`}
                          className="mt-1 text-xs font-medium leading-relaxed text-slate-600 line-clamp-1"
                        >
                          {prod.summary}
                        </p>
                        {prod.description && (
                          <p
                            id={`product-desc-${prod.id}`}
                            className="mt-0.5 flex-1 text-[11px] leading-relaxed text-slate-400 line-clamp-1"
                          >
                            {prod.description}
                          </p>
                        )}

                        <div
                          id={`product-price-${prod.id}`}
                          className="mt-3 flex items-baseline gap-1.5 pt-2"
                        >
                          {discountRate > 0 && (
                            <span className="text-sm font-semibold text-rose-600">
                              {discountRate}%
                            </span>
                          )}
                          <span className="text-base font-semibold text-slate-900">
                            {prod.price.toLocaleString()}원
                          </span>
                          {prod.originalPrice > prod.price && (
                            <span className="text-xs text-slate-400 line-through">
                              {prod.originalPrice.toLocaleString()}원
                            </span>
                          )}
                        </div>

                        <div className="mt-3 grid grid-cols-5 gap-1.5">
                          <button
                            type="button"
                            disabled={prod.inStock === false}
                            onClick={() => handleAddToCart(prod)}
                            className="col-span-2 rounded-xl border border-stone-200 bg-stone-50 py-2.5 text-xs font-medium text-slate-700 hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            {prod.inStock === false ? '일시품절' : '담기'}
                          </button>
                          <button
                            type="button"
                            disabled={prod.inStock === false}
                            onClick={() => handleOpenProductCheckout(prod)}
                            className="col-span-3 rounded-xl py-2.5 text-xs font-semibold text-white transition hover:opacity-95 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
                            style={prod.inStock === false ? undefined : { backgroundColor: primary }}
                          >
                            {prod.inStock === false ? '품절' : '구매하기'}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {/* ========================================================================
            [디자인 E: classic] 정통 마켓·스토어형
           ======================================================================== */}
        {layoutStyle === 'classic' && (
          <>
            <header
              id="top-header"
              className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md"
            >
              <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
                <div className="flex min-w-0 items-center gap-2.5">
                  <StudioIndexBadge
                    show={showIndexBadge}
                    code="1-1"
                    label="브랜드 간판"
                    sectionFilter="hero"
                    editorAnchorId="editor-1-1"
                  />
                  <a href="#" className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm font-semibold text-white"
                      style={{ backgroundColor: primary }}
                    >
                      {config.brand.name.slice(0, 1)}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          id="field-brand-name"
                          className="truncate text-lg font-semibold tracking-tight text-slate-900"
                        >
                          {config.brand.name}
                        </span>
                        <span
                          id="field-brand-category"
                          className="shrink-0 whitespace-nowrap rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600"
                        >
                          {config.brand.category}
                        </span>
                      </div>
                      {config.brand.slogan && (
                        <span
                          id="field-brand-slogan"
                          className="block truncate text-[11px] font-medium text-slate-400"
                        >
                          {config.brand.slogan}
                        </span>
                      )}
                    </div>
                  </a>
                </div>

                <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => setCartDrawerOpen(true)}
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                  >
                    <ShoppingCart className="h-3.5 w-3.5 shrink-0" />
                    <span>장바구니 ({totalCartCount})</span>
                  </button>
                  {renderAuthHeaderButtons('classic')}
                  {onToggleStudioDrawer && (
                    <>
                      <Link
                        href="/admin01"
                        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        스토어 관리실
                      </Link>
                      <button
                        type="button"
                        onClick={onToggleStudioDrawer}
                        className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-300"
                      >
                        <Wrench className="h-3.5 w-3.5 shrink-0" />
                        <span>{drawerOpen ? '셋업 접기' : '내 가게 셋업'}</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="border-t border-slate-100 bg-white">
                {renderHeaderNav(
                  'mx-auto flex max-w-6xl items-center gap-6 overflow-x-auto px-4 py-2.5 text-xs font-semibold text-slate-700 sm:px-6 sm:text-sm',
                  'shrink-0 pb-1 hover:text-slate-950'
                )}
              </div>
            </header>

            <section id="hero" className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 sm:pt-8">
              <div
                id="field-hero-image"
                className="relative overflow-hidden rounded-3xl bg-slate-800 text-white shadow-lg"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={config.brand.heroImage}
                  alt={config.brand.name}
                  className="absolute inset-0 h-full w-full object-cover"
                />
                <div
                  className="absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(90deg, rgba(15, 23, 42, 0.84) 0%, rgba(15, 23, 42, 0.56) 50%, rgba(15, 23, 42, 0.12) 100%)',
                  }}
                />
                <div className="relative px-6 py-14 sm:px-12 sm:py-20">
                  <div className="mb-2">
                    <StudioIndexBadge
                      show={showIndexBadge}
                      code="1-3"
                      label="히어로 배너"
                      sectionFilter="hero"
                      editorAnchorId="editor-1-3"
                    />
                  </div>
                  <span
                    id="field-hero-badge"
                    className="inline-block rounded-md px-2.5 py-1 text-xs font-semibold text-white"
                    style={{ backgroundColor: primary }}
                  >
                    {config.brand.heroBadge}
                  </span>
                  <h1
                    id="field-hero-title"
                    className="mt-4 max-w-lg whitespace-pre-line text-xl font-semibold leading-snug sm:text-2xl lg:text-[2rem]"
                  >
                    {config.brand.heroTitle}
                  </h1>
                  <p
                    id="field-hero-subtitle"
                    className="mt-3 max-w-lg whitespace-pre-line text-xs leading-relaxed text-slate-100 sm:text-sm"
                  >
                    {config.brand.heroSubtitle}
                  </p>
                  <div className="mt-6 flex flex-wrap gap-2.5">
                    <a
                      id="field-hero-cta"
                      href="#products"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white px-5 py-3 text-xs font-semibold text-slate-900 shadow hover:bg-slate-100 sm:text-sm"
                    >
                      {config.brand.ctaText} <ArrowRight className="h-4 w-4" />
                    </a>
                  </div>
                </div>
              </div>
            </section>

            <section id="products" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
              <div
                id="products-heading"
                className="mb-5 flex items-end justify-between border-b border-slate-200 pb-4"
              >
                <div>
                  <div className="mb-1.5">
                    <StudioIndexBadge
                      show={showIndexBadge}
                      code="2-1"
                      label="쇼핑몰 진열대 제목"
                      sectionFilter="shop"
                      editorAnchorId="editor-2-1"
                    />
                  </div>
                  {productSectionBadge ? (
                    <span
                      id="field-product-badge"
                      className="mb-1 inline-block text-[11px] font-semibold uppercase tracking-widest"
                      style={{ color: primary }}
                    >
                      {productSectionBadge}
                    </span>
                  ) : showIndexBadge ? (
                    <span
                      id="field-product-badge"
                      className="mb-1 inline-block rounded border border-dashed border-amber-400 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800"
                    >
                      [2-1] 진열대 상단 배지 (비어있음)
                    </span>
                  ) : null}
                  <h2
                    id="field-product-title"
                    className="text-xl font-semibold text-slate-900 sm:text-2xl"
                  >
                    {productSectionTitle}
                  </h2>
                  {productSectionSubtitle && (
                    <p id="field-product-subtitle" className="mt-1 text-xs text-slate-500">
                      {productSectionSubtitle}
                    </p>
                  )}
                </div>
              </div>

              {renderProductFilterBar()}

              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                {filteredProducts.map((prod, idx) => {
                  const prodNo = getProductNumber(prod.id, idx);
                  const discountRate =
                    prod.originalPrice > prod.price
                      ? Math.round(((prod.originalPrice - prod.price) / prod.originalPrice) * 100)
                      : 0;
                  return (
                    <div
                      key={prod.id}
                      id={`product-card-${prod.id}`}
                      className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition hover:shadow-lg"
                    >
                      <div className="relative aspect-[4/3] overflow-hidden bg-slate-100">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={prod.imageUrl}
                          alt={prod.name}
                          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                        />
                        <div className="absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
                          <StudioIndexBadge
                            show={showIndexBadge}
                            code={`2-2 #${prodNo}`}
                            label={`제품 #${prodNo}`}
                            sectionFilter="shop"
                            editorAnchorId={`editor-prod-${prod.id}`}
                          />
                          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-slate-900 text-xs font-semibold text-white">
                            {prodNo}
                          </span>
                          {prod.badge && (
                            <span
                              id={`product-badge-${prod.id}`}
                              className="rounded-md px-2 py-0.5 text-[11px] font-semibold text-white"
                              style={{ backgroundColor: primary }}
                            >
                              {prod.badge}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-1 flex-col p-4">
                        <div className="flex items-center justify-between text-xs text-amber-500">
                          <span className="inline-flex items-center gap-1 font-medium">
                            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                            <span className="text-slate-700">4.9</span>
                          </span>
                          <span
                            id={`product-cat-${prod.id}`}
                            className="text-[11px] text-slate-400"
                          >
                            {prod.categoryTag || config.brand.category}
                          </span>
                        </div>
                        <h3
                          id={`product-name-${prod.id}`}
                          className="mt-1.5 text-sm font-semibold text-slate-900 line-clamp-1"
                        >
                          {prod.name}
                        </h3>
                        <p
                          id={`product-summary-${prod.id}`}
                          className="mt-1 text-xs font-medium text-slate-600 line-clamp-1"
                        >
                          {prod.summary}
                        </p>
                        {prod.description && (
                          <p
                            id={`product-desc-${prod.id}`}
                            className="mt-0.5 flex-1 text-[11px] text-slate-400 line-clamp-1"
                          >
                            {prod.description}
                          </p>
                        )}

                        <div className="mt-4 border-t border-slate-100 pt-3">
                          <div id={`product-price-${prod.id}`}>
                            {prod.originalPrice > prod.price && (
                              <span className="block text-[11px] text-slate-400 line-through">
                                {prod.originalPrice.toLocaleString()}원
                              </span>
                            )}
                            <div className="flex items-baseline gap-1.5">
                              {discountRate > 0 && (
                                <span className="text-base font-semibold text-rose-600">
                                  {discountRate}%
                                </span>
                              )}
                              <span className="text-lg font-semibold text-slate-900">
                                {prod.price.toLocaleString()}원
                              </span>
                            </div>
                          </div>

                          <div className="mt-3 grid grid-cols-5 gap-1.5">
                            <button
                              type="button"
                              disabled={prod.inStock === false}
                              onClick={() => handleAddToCart(prod)}
                              className="col-span-2 rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45"
                            >
                              {prod.inStock === false ? '일시품절' : '담기'}
                            </button>
                            <button
                              type="button"
                              disabled={prod.inStock === false}
                              onClick={() => handleOpenProductCheckout(prod)}
                              className="col-span-3 flex items-center justify-center gap-1 rounded-xl py-2.5 text-xs font-semibold text-white transition hover:opacity-95 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
                              style={prod.inStock === false ? undefined : { backgroundColor: primary }}
                            >
                              <ShoppingBag className="h-3.5 w-3.5" />
                              {prod.inStock === false ? '품절' : '구매하기'}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {/* ========================================================================
            [디자인 D: editorial] 감성 매거진 부티크형
           ======================================================================== */}
        {layoutStyle === 'editorial' && (
          <>
            <header
              id="top-header"
              className="sticky top-0 z-30 border-b border-stone-300/80 bg-[#F6F3EC]/95 backdrop-blur-md"
            >
              <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
                {renderHeaderNav(
                  'hidden items-center gap-3.5 text-xs font-semibold tracking-wide text-stone-600 md:flex xl:gap-5',
                  'hover:text-stone-950'
                )}

                <div className="flex min-w-0 flex-col items-center text-center">
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    <StudioIndexBadge
                      show={showIndexBadge}
                      code="1-1"
                      label="브랜드 간판"
                      sectionFilter="hero"
                      editorAnchorId="editor-1-1"
                    />
                    <a
                      href="#"
                      id="field-brand-name"
                      className="font-serif-kr truncate text-xl font-bold tracking-tight text-stone-900 sm:text-2xl"
                    >
                      {config.brand.name}
                    </a>
                    {config.brand.category && (
                      <span
                        id="field-brand-category"
                        className="shrink-0 whitespace-nowrap rounded-full bg-stone-200 px-2 py-0.5 text-[10px] font-semibold text-stone-700"
                      >
                        {config.brand.category}
                      </span>
                    )}
                  </div>
                  {config.brand.slogan && (
                    <span
                      id="field-brand-slogan"
                      className="mt-0.5 max-w-[220px] truncate text-[11px] text-stone-500 xl:max-w-xs"
                    >
                      {config.brand.slogan}
                    </span>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => setCartDrawerOpen(true)}
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-stone-400 px-3 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-200/60"
                  >
                    <ShoppingCart className="h-3.5 w-3.5 shrink-0" />
                    <span>{totalCartCount}</span>
                  </button>
                  {renderAuthHeaderButtons('editorial')}
                  {onToggleStudioDrawer && (
                    <>
                      <Link
                        href="/admin01"
                        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800"
                      >
                        스토어 관리실
                      </Link>
                      <button
                        type="button"
                        onClick={onToggleStudioDrawer}
                        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-amber-400 px-3 py-1.5 text-xs font-semibold text-stone-900"
                      >
                        <Wrench className="h-3 w-3 shrink-0" />
                        <span>{drawerOpen ? '셋업 접기' : '셋업'}</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            </header>

            <section
              id="hero"
              className="mx-auto max-w-5xl px-4 pt-12 pb-10 text-center sm:px-6 sm:pt-16"
            >
              <div className="mb-2 flex justify-center">
                <StudioIndexBadge
                  show={showIndexBadge}
                  code="1-3"
                  label="히어로 배너"
                  sectionFilter="hero"
                  editorAnchorId="editor-1-3"
                />
              </div>
              <p
                id="field-hero-badge"
                className="inline-block rounded-full px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.15em] text-white"
                style={{ backgroundColor: primary }}
              >
                {config.brand.heroBadge}
              </p>
              <h1
                id="field-hero-title"
                className="font-serif-kr mx-auto mt-4 max-w-2xl whitespace-pre-line text-2xl font-bold leading-[1.38] text-stone-900 sm:text-3xl lg:text-[2.25rem]"
              >
                {config.brand.heroTitle}
              </h1>
              <p
                id="field-hero-subtitle"
                className="mx-auto mt-4 max-w-xl whitespace-pre-line text-sm leading-relaxed text-stone-600"
              >
                {config.brand.heroSubtitle}
              </p>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <a
                  id="field-hero-cta"
                  href="#products"
                  className="inline-flex items-center gap-2 rounded-full px-8 py-3.5 text-xs font-semibold tracking-wider text-white transition hover:opacity-90 sm:text-sm"
                  style={{ backgroundColor: primary }}
                >
                  {config.brand.ctaText}
                </a>
                <button
                  type="button"
                  onClick={() => setRegisterModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-stone-400 px-6 py-3.5 text-xs font-medium text-stone-800 hover:bg-stone-200/50 sm:text-sm"
                >
                  프라이빗 단골 혜택 받기
                </button>
              </div>

              <div
                id="field-hero-image"
                className="mt-10 overflow-hidden rounded-2xl border border-stone-300 bg-stone-200 shadow-sm"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={config.brand.heroImage}
                  alt={config.brand.name}
                  className="aspect-[16/8] w-full object-cover"
                />
              </div>
            </section>

            <section id="products" className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
              <div id="products-heading" className="mb-8 text-center">
                <div className="mb-1.5 flex justify-center">
                  <StudioIndexBadge
                    show={showIndexBadge}
                    code="2-1"
                    label="쇼핑몰 진열대 제목"
                    sectionFilter="shop"
                    editorAnchorId="editor-2-1"
                  />
                </div>
                {productSectionBadge ? (
                  <span
                    id="field-product-badge"
                    className="inline-block text-[11px] font-semibold uppercase tracking-[0.25em] text-stone-500"
                  >
                    {productSectionBadge}
                  </span>
                ) : showIndexBadge ? (
                  <span
                    id="field-product-badge"
                    className="inline-block rounded border border-dashed border-amber-400 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800"
                  >
                    [2-1] 진열대 상단 배지 (비어있음)
                  </span>
                ) : null}
                <h2
                  id="field-product-title"
                  className="font-serif-kr mt-2 text-2xl font-bold text-stone-900 sm:text-3xl"
                >
                  {productSectionTitle}
                </h2>
                {productSectionSubtitle && (
                  <p id="field-product-subtitle" className="mt-1.5 text-xs text-stone-500">
                    {productSectionSubtitle}
                  </p>
                )}
              </div>

              {renderProductFilterBar()}

              <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
                {filteredProducts.map((prod, idx) => {
                  const prodNo = getProductNumber(prod.id, idx);
                  return (
                    <div
                      key={prod.id}
                      id={`product-card-${prod.id}`}
                      className="group flex flex-col border-t border-stone-300 pt-4"
                    >
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-1 text-xs text-stone-500">
                        <div className="flex items-center gap-1.5">
                          <StudioIndexBadge
                            show={showIndexBadge}
                            code={`2-2 #${prodNo}`}
                            label={`제품 #${prodNo}`}
                            sectionFilter="shop"
                            editorAnchorId={`editor-prod-${prod.id}`}
                          />
                          <span className="font-serif-kr italic">No. 0{prodNo}</span>
                        </div>
                        {prod.badge && (
                          <span
                            id={`product-badge-${prod.id}`}
                            className="font-semibold"
                            style={{ color: primary }}
                          >
                            {prod.badge}
                          </span>
                        )}
                      </div>

                      <div className="aspect-[4/5] overflow-hidden rounded-xl bg-stone-200">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={prod.imageUrl}
                          alt={prod.name}
                          className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                        />
                      </div>

                      <span
                        id={`product-cat-${prod.id}`}
                        className="mt-3 w-fit text-[11px] font-medium text-stone-400"
                      >
                        {prod.categoryTag || config.brand.category}
                      </span>
                      <h3
                        id={`product-name-${prod.id}`}
                        className="font-serif-kr mt-1 text-base font-bold text-stone-900"
                      >
                        {prod.name}
                      </h3>
                      <p
                        id={`product-summary-${prod.id}`}
                        className="mt-1 text-xs font-medium leading-relaxed text-stone-700 line-clamp-1"
                      >
                        {prod.summary}
                      </p>
                      {prod.description && (
                        <p
                          id={`product-desc-${prod.id}`}
                          className="mt-0.5 flex-1 text-[11px] leading-relaxed text-stone-500 line-clamp-1"
                        >
                          {prod.description}
                        </p>
                      )}

                      <div className="mt-4 border-t border-stone-300/70 pt-3">
                        <div id={`product-price-${prod.id}`} className="mb-2.5 flex items-baseline gap-2">
                          {prod.originalPrice > prod.price && (
                            <span className="text-xs text-stone-400 line-through">
                              ₩{prod.originalPrice.toLocaleString()}
                            </span>
                          )}
                          <span className="text-base font-semibold text-stone-900">
                            ₩{prod.price.toLocaleString()}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            disabled={prod.inStock === false}
                            onClick={() => handleAddToCart(prod)}
                            className="rounded-full border border-stone-400 py-2 text-xs font-medium text-stone-800 transition hover:bg-stone-200/60 disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            {prod.inStock === false ? '일시품절' : '담기'}
                          </button>
                          <button
                            type="button"
                            disabled={prod.inStock === false}
                            onClick={() => handleOpenProductCheckout(prod)}
                            className="rounded-full border border-stone-900 bg-stone-900 py-2 text-xs font-medium text-[#F6F3EC] transition hover:bg-transparent hover:text-stone-900 disabled:cursor-not-allowed disabled:border-stone-300 disabled:bg-stone-300 disabled:text-stone-600"
                          >
                            {prod.inStock === false ? '품절' : '구매하기'}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {/* ========================================================================
            [디자인 A: showroom] 모던 플래그십 쇼룸형
           ======================================================================== */}
        {layoutStyle === 'showroom' && (
          <>
            <header
              id="top-header"
              className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md"
            >
              <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
                <div className="flex min-w-0 items-center gap-2.5">
                  <StudioIndexBadge
                    show={showIndexBadge}
                    code="1-1"
                    label="브랜드 간판"
                    sectionFilter="hero"
                    editorAnchorId="editor-1-1"
                  />
                  <a href="#" className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-semibold text-white shadow-xs"
                      style={{ backgroundColor: primary }}
                    >
                      {config.brand.name.slice(0, 1)}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          id="field-brand-name"
                          className="truncate text-base font-semibold tracking-tight text-slate-900 sm:text-lg"
                        >
                          {config.brand.name}
                        </span>
                        {config.brand.category && (
                          <span
                            id="field-brand-category"
                            className="shrink-0 whitespace-nowrap rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600"
                          >
                            {config.brand.category}
                          </span>
                        )}
                      </div>
                      {config.brand.slogan && (
                        <span
                          id="field-brand-slogan"
                          className="block truncate text-[11px] text-slate-500"
                        >
                          {config.brand.slogan}
                        </span>
                      )}
                    </div>
                  </a>
                </div>

                {renderHeaderNav(
                  'hidden items-center gap-3.5 text-xs font-medium text-slate-600 md:flex xl:gap-5',
                  'hover:text-slate-950'
                )}

                <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => setCartDrawerOpen(true)}
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 shadow-xs hover:bg-slate-50"
                  >
                    <ShoppingCart className="h-3.5 w-3.5 shrink-0" />
                    <span>({totalCartCount})</span>
                  </button>
                  {renderAuthHeaderButtons('showroom')}
                  {onToggleStudioDrawer && (
                    <>
                      <Link
                        href="/admin01"
                        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-slate-800"
                      >
                        스토어 관리실
                      </Link>
                      <button
                        type="button"
                        onClick={onToggleStudioDrawer}
                        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 shadow-xs hover:bg-amber-300"
                      >
                        <Wrench className="h-3.5 w-3.5 shrink-0" />
                        <span>{drawerOpen ? '셋업 접기' : '셋업'}</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            </header>

            <section id="hero" className="relative overflow-hidden bg-slate-800 text-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                id="field-hero-image"
                src={config.brand.heroImage}
                alt={config.brand.name}
                className="absolute inset-0 h-full w-full object-cover object-center"
              />
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(15, 23, 42, 0.86) 0%, rgba(15, 23, 42, 0.62) 45%, rgba(15, 23, 42, 0.15) 78%, rgba(15, 23, 42, 0.05) 100%)',
                }}
              />

              <div className="relative mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
                <div className="max-w-lg">
                  <div className="mb-2">
                    <StudioIndexBadge
                      show={showIndexBadge}
                      code="1-3"
                      label="히어로 배너"
                      sectionFilter="hero"
                      editorAnchorId="editor-1-3"
                    />
                  </div>
                  <span
                    id="field-hero-badge"
                    className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold text-white shadow-xs"
                    style={{ backgroundColor: primary }}
                  >
                    <Award className="h-3 w-3" /> {config.brand.heroBadge}
                  </span>
                  <h1
                    id="field-hero-title"
                    className="mt-4 whitespace-pre-line text-2xl font-semibold leading-[1.3] tracking-tight text-white sm:text-3xl lg:text-[2.25rem]"
                  >
                    {config.brand.heroTitle}
                  </h1>
                  <p
                    id="field-hero-subtitle"
                    className="mt-3 max-w-md whitespace-pre-line text-xs leading-relaxed text-slate-100 sm:text-sm"
                  >
                    {config.brand.heroSubtitle}
                  </p>

                  <div className="mt-7 flex flex-wrap gap-2.5">
                    <a
                      id="field-hero-cta"
                      href="#products"
                      className="inline-flex items-center gap-2 rounded-xl px-6 py-3.5 text-xs font-semibold text-white shadow-lg transition hover:-translate-y-0.5 sm:text-sm"
                      style={{ backgroundColor: primary }}
                    >
                      {config.brand.ctaText} <ArrowRight className="h-4 w-4" />
                    </a>
                    <button
                      type="button"
                      onClick={() => setRegisterModalOpen(true)}
                      className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3.5 text-xs font-semibold text-slate-900 shadow-md hover:bg-slate-100 sm:text-sm"
                    >
                      <Gift className="h-4 w-4 text-rose-500" />
                      단골 혜택 알림받기
                    </button>
                  </div>
                </div>
              </div>
            </section>

            <section id="products" className="mx-auto max-w-5xl px-4 py-16 sm:px-6 sm:py-20">
              <div id="products-heading" className="mb-8 text-center">
                <div className="mb-1.5 flex justify-center">
                  <StudioIndexBadge
                    show={showIndexBadge}
                    code="2-1"
                    label="쇼핑몰 진열대 제목"
                    sectionFilter="shop"
                    editorAnchorId="editor-2-1"
                  />
                </div>
                {productSectionBadge ? (
                  <span
                    id="field-product-badge"
                    className="inline-block rounded-full border border-slate-200/80 bg-white px-3.5 py-1 text-xs font-semibold uppercase tracking-wider shadow-xs"
                    style={{ color: primary }}
                  >
                    {productSectionBadge}
                  </span>
                ) : showIndexBadge ? (
                  <span
                    id="field-product-badge"
                    className="inline-block rounded border border-dashed border-amber-400 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800"
                  >
                    [2-1] 진열대 상단 배지 (비어있음)
                  </span>
                ) : null}
                <h2
                  id="field-product-title"
                  className="mt-3 text-2xl font-semibold text-slate-900 sm:text-4xl"
                >
                  {productSectionTitle}
                </h2>
                {productSectionSubtitle && (
                  <p id="field-product-subtitle" className="mt-2 text-xs text-slate-500 sm:text-sm">
                    {productSectionSubtitle}
                  </p>
                )}
              </div>

              {renderProductFilterBar()}

              <div className="space-y-7">
                {filteredProducts.map((prod, index) => {
                  const prodNo = getProductNumber(prod.id, index);
                  const discountRate =
                    prod.originalPrice > prod.price
                      ? Math.round(((prod.originalPrice - prod.price) / prod.originalPrice) * 100)
                      : 0;
                  return (
                    <div
                      key={prod.id}
                      id={`product-card-${prod.id}`}
                      className="grid items-center gap-7 overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-5 shadow-xs transition hover:shadow-xl sm:p-8 md:grid-cols-12"
                    >
                      <div
                        className={`relative aspect-[4/3] overflow-hidden rounded-2xl bg-slate-100 md:col-span-5 ${index % 2 === 1 ? 'md:order-2' : ''
                          }`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={prod.imageUrl}
                          alt={prod.name}
                          className="h-full w-full object-cover"
                        />
                        <div className="absolute left-3.5 top-3.5 flex flex-wrap items-center gap-1.5">
                          <StudioIndexBadge
                            show={showIndexBadge}
                            code={`2-2 #${prodNo}`}
                            label={`제품 #${prodNo}`}
                            sectionFilter="shop"
                            editorAnchorId={`editor-prod-${prod.id}`}
                          />
                          {prod.badge && (
                            <span
                              id={`product-badge-${prod.id}`}
                              className="rounded-full px-3 py-1 text-xs font-semibold text-white shadow"
                              style={{ backgroundColor: primary }}
                            >
                              {prod.badge}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="md:col-span-7">
                        <div className="flex items-center gap-2">
                          <span
                            className="font-mono text-xs font-semibold"
                            style={{ color: primary }}
                          >
                            SIGNATURE 0{prodNo}
                          </span>
                          <span
                            id={`product-cat-${prod.id}`}
                            className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600"
                          >
                            {prod.categoryTag || config.brand.category}
                          </span>
                        </div>
                        <h3
                          id={`product-name-${prod.id}`}
                          className="mt-1.5 text-xl font-semibold text-slate-900 sm:text-2xl"
                        >
                          {prod.name}
                        </h3>
                        <p
                          id={`product-summary-${prod.id}`}
                          className="mt-2 text-sm font-medium text-slate-700"
                        >
                          {prod.summary}
                        </p>
                        <p
                          id={`product-desc-${prod.id}`}
                          className="mt-2.5 text-xs leading-relaxed text-slate-500 sm:text-sm"
                        >
                          {prod.description}
                        </p>

                        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-5">
                          <div id={`product-price-${prod.id}`}>
                            {prod.originalPrice > prod.price && (
                              <span className="block text-xs text-slate-400 line-through">
                                정상가 {prod.originalPrice.toLocaleString()}원
                              </span>
                            )}
                            <div className="flex items-baseline gap-2">
                              {discountRate > 0 && (
                                <span className="text-xl font-semibold text-rose-600">
                                  {discountRate}%
                                </span>
                              )}
                              <span className="text-2xl font-semibold text-slate-900">
                                {prod.price.toLocaleString()}원
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={prod.inStock === false}
                              onClick={() => handleAddToCart(prod)}
                              className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-300 bg-white px-4 py-3.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 sm:text-sm"
                            >
                              <ShoppingCart className="h-4 w-4" />
                              {prod.inStock === false ? '일시품절' : '장바구니'}
                            </button>
                            <button
                              type="button"
                              disabled={prod.inStock === false}
                              onClick={() => handleOpenProductCheckout(prod)}
                              className="inline-flex items-center gap-2 rounded-2xl px-6 py-3.5 text-xs font-semibold text-white shadow-md transition hover:-translate-y-0.5 hover:opacity-95 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 disabled:shadow-none sm:text-sm"
                              style={prod.inStock === false ? undefined : { backgroundColor: primary }}
                            >
                              <ShoppingBag className="h-4 w-4" />
                              {prod.inStock === false ? '품절' : '바로 구매하기'}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {/* ========================================================================
            하단 공통 섹션 (순차 고정: 3.브랜드섹션 -> 4.회사소개 -> 5.리뷰·커뮤니티 -> 6.푸터)
           ======================================================================== */}

        {/* 3. 브랜드섹션 (우리 브랜드만의 특징 · USP) */}
        {config.sections.usp.enabled && (
          <section id="usp" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
            <div className="text-center">
              <div className="mb-2 flex justify-center">
                <StudioIndexBadge
                  show={showIndexBadge}
                  code="3-1"
                  label="브랜드 특징 제목"
                  sectionFilter="usp"
                  editorAnchorId="editor-3-1"
                />
              </div>
              <h2
                id="field-usp-title"
                className={`text-2xl font-semibold text-slate-900 sm:text-3xl ${layoutStyle === 'editorial' ? 'font-serif-kr font-bold text-stone-900' : ''
                  }`}
              >
                {config.sections.usp.title}
              </h2>
              <p id="field-usp-subtitle" className="mt-2 text-sm text-slate-500">
                {config.sections.usp.subtitle}
              </p>
            </div>

            <div className="mt-12 grid gap-6 md:grid-cols-3">
              {config.sections.usp.items.map((item, i) => (
                <div
                  key={i}
                  id={`usp-card-${i}`}
                  className={`rounded-3xl p-7 ${layoutStyle === 'editorial'
                    ? 'border border-stone-300 bg-[#FAF8F4]'
                    : 'border border-slate-200/80 bg-white shadow-xs'
                    }`}
                >
                  <div className="mb-3 flex items-center justify-between">
                    <div
                      className="inline-flex h-12 w-12 items-center justify-center rounded-2xl text-white"
                      style={{ backgroundColor: primary }}
                    >
                      {renderUspIcon(item.icon)}
                    </div>
                    <StudioIndexBadge
                      show={showIndexBadge}
                      code={`3-2 #${i + 1}`}
                      label={`특징 #${i + 1}`}
                      sectionFilter="usp"
                      editorAnchorId={`editor-usp-${i}`}
                    />
                  </div>
                  <h3 className="text-lg font-semibold text-slate-900">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.desc}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 4. 회사소개섹션 (브랜드 스토리 & 핵심 지표) */}
        {config.sections.about.enabled && (
          <section
            id="about"
            className={
              layoutStyle === 'editorial'
                ? 'border-t border-stone-300/80 bg-[#EFECE4] py-16 sm:py-24'
                : layoutStyle === 'showroom'
                  ? 'border-y border-slate-200/80 bg-white py-16 sm:py-24'
                  : 'bg-slate-50 py-16 sm:py-24'
            }
          >
            <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 sm:px-6 md:grid-cols-2">
              <div id="field-about-image" className="overflow-hidden rounded-3xl shadow-lg">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={config.sections.about.imageUrl}
                  alt="브랜드 스토리"
                  className="h-full max-h-[400px] w-full object-cover"
                />
              </div>

              <div id="about-content">
                <div className="mb-2">
                  <StudioIndexBadge
                    show={showIndexBadge}
                    code="4-1"
                    label="회사 · 매장 소개"
                    sectionFilter="about"
                    editorAnchorId="editor-4-1"
                  />
                </div>
                <span
                  id="field-about-badge"
                  className="inline-block rounded-full px-3 py-1 text-xs font-semibold text-white"
                  style={{ backgroundColor: primary }}
                >
                  {config.sections.about.badge}
                </span>
                <h2
                  id="field-about-title"
                  className={`mt-4 whitespace-pre-line text-2xl font-semibold leading-snug text-slate-900 sm:text-3xl ${layoutStyle === 'editorial' ? 'font-serif-kr font-bold text-stone-900' : ''
                    }`}
                >
                  {config.sections.about.title}
                </h2>
                <p
                  id="field-about-desc"
                  className="mt-4 whitespace-pre-line text-sm leading-relaxed text-slate-600"
                >
                  {config.sections.about.description}
                </p>

                <div
                  id="about-stats"
                  className={`mt-8 border-t pt-6 ${layoutStyle === 'editorial' ? 'border-stone-300' : 'border-slate-200'
                    }`}
                >
                  {showIndexBadge && (
                    <div className="mb-3">
                      <StudioIndexBadge
                        show={showIndexBadge}
                        code="4-2"
                        label="핵심 강조 지표"
                        sectionFilter="about"
                        editorAnchorId="editor-4-2"
                      />
                    </div>
                  )}
                  <div className="grid grid-cols-3 gap-4">
                    {config.sections.about.stats.map((st, idx) => (
                      <div key={idx} id={`about-stat-${idx}`}>
                        <p className="text-xl font-semibold sm:text-2xl" style={{ color: primary }}>
                          {st.value}
                        </p>
                        <p className="mt-0.5 text-xs font-medium text-slate-500">{st.label}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 5-1. 인스타형 포토리뷰 갤러리 */}
        <PhotoReviewSection
          photoReviewsConfig={config.sections.photoReviews}
          products={config.products}
          primaryColor={primary}
          brandName={config.brand.name}
          layoutStyle={layoutStyle}
          showStudioIndex={showIndexBadge}
        />

        {/* 5-2. 베스트 텍스트 고객 후기 */}
        {config.sections.reviews.enabled && (
          <section
            id="reviews"
            className={
              layoutStyle === 'editorial'
                ? 'border-y border-stone-300 bg-[#EFECE4] py-16 sm:py-24'
                : 'border-y border-slate-200/80 bg-slate-100/80 py-16 sm:py-24'
            }
          >
            <div className="mx-auto max-w-6xl px-4 sm:px-6">
              <div id="reviews-heading" className="text-center">
                <div className="mb-2 flex justify-center">
                  <StudioIndexBadge
                    show={showIndexBadge}
                    code="5-2"
                    label="베스트 텍스트 후기"
                    sectionFilter="community"
                    editorAnchorId="editor-5-2"
                  />
                </div>
                <h2
                  id="field-reviews-title"
                  className={`text-2xl font-semibold text-slate-900 sm:text-3xl ${layoutStyle === 'editorial' ? 'font-serif-kr font-bold text-stone-900' : ''
                    }`}
                >
                  {config.sections.reviews.title}
                </h2>
                <p id="field-reviews-subtitle" className="mt-2 text-sm text-slate-600">
                  {config.sections.reviews.subtitle}
                </p>
              </div>

              <div className="mt-12 grid gap-6 md:grid-cols-3">
                {config.sections.reviews.items.map((rev, revIdx) => (
                  <div
                    key={rev.id}
                    id={`review-card-${rev.id}`}
                    className={`flex flex-col justify-between rounded-3xl p-6 shadow-xs ${layoutStyle === 'editorial'
                      ? 'border border-stone-300 bg-[#FAF8F4] text-stone-800'
                      : 'border border-slate-200/80 bg-white text-slate-800'
                      }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1 text-amber-400">
                          {Array.from({ length: rev.rating }).map((_, idx) => (
                            <Star key={idx} className="h-4 w-4 fill-amber-400" />
                          ))}
                        </div>
                        <StudioIndexBadge
                          show={showIndexBadge}
                          code={`5-2 #${revIdx + 1}`}
                          label={`후기 #${revIdx + 1}`}
                          sectionFilter="community"
                          editorAnchorId="editor-5-2"
                        />
                      </div>
                      <p className="mt-4 text-sm leading-relaxed text-slate-700">
                        &ldquo;{rev.content}&rdquo;
                      </p>
                    </div>
                    <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4 text-xs">
                      <span className="font-semibold text-slate-900">{rev.author}</span>
                      <span
                        className="rounded-full px-2.5 py-1 font-medium text-white"
                        style={{ backgroundColor: primary }}
                      >
                        {rev.tag}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 5-3. 단골 커뮤니티 · 공지사항 · 1:1 문의 게시판 */}
        <StoreBoardSection
          primaryColor={primary}
          brandName={config.brand.name}
          layoutStyle={layoutStyle}
          communityConfig={config.sections.community}
          showStudioIndex={showIndexBadge}
        />

        {/* 5-4. 자주 묻는 질문 (FAQ) */}
        {config.sections.faq.enabled && (
          <section id="faq" className="mx-auto max-w-4xl px-4 py-16 sm:px-6 sm:py-24">
            <div className="mb-2 flex justify-center">
              <StudioIndexBadge
                show={showIndexBadge}
                code="5-4"
                label="자주 묻는 질문 (FAQ)"
                sectionFilter="community"
                editorAnchorId="editor-5-4"
              />
            </div>
            <h2
              id="faq-heading"
              className={`text-center text-2xl font-semibold text-slate-900 sm:text-3xl ${layoutStyle === 'editorial' ? 'font-serif-kr font-bold text-stone-900' : ''
                }`}
            >
              {config.sections.faq.title}
            </h2>
            <div className="mt-10 space-y-3">
              {config.sections.faq.items.map((faq, faqIdx) => {
                const open = openFaqId === faq.id;
                return (
                  <div
                    key={faq.id}
                    id={`faq-item-${faq.id}`}
                    className={`overflow-hidden rounded-2xl border ${layoutStyle === 'editorial'
                      ? 'border-stone-300 bg-[#FAF8F4]'
                      : 'border-slate-200 bg-white'
                      }`}
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqId(open ? null : faq.id)}
                      className="flex w-full items-center justify-between px-6 py-4 text-left text-sm font-semibold text-slate-900 hover:bg-slate-50/60"
                    >
                      <span className="flex items-center gap-2">
                        {showIndexBadge && (
                          <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950">
                            5-4 #{faqIdx + 1}
                          </span>
                        )}
                        <span>Q. {faq.question}</span>
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 text-slate-400 transition ${open ? 'rotate-180' : ''
                          }`}
                      />
                    </button>
                    {open && (
                      <div className="border-t border-slate-100 px-6 py-4 text-sm leading-relaxed text-slate-600">
                        {faq.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* 6-1. 하단 사업자 푸터 */}
        <footer
          id="footer"
          className={`border-t py-12 text-xs ${layoutStyle === 'editorial'
            ? 'border-stone-300 bg-[#EAE6DC] text-stone-600'
            : 'border-slate-200 bg-white text-slate-500'
            }`}
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-3">
              <StudioIndexBadge
                show={showIndexBadge}
                code="6-1"
                label="하단 푸터 정보"
                sectionFilter="footer"
                editorAnchorId="editor-6-1"
              />
            </div>
            <div className="flex flex-col justify-between gap-6 sm:flex-row">
              <div className="space-y-1.5">
                {config.brand.logoUrl ? (
                  <div className="mb-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={config.brand.logoUrl}
                      alt={config.brand.name}
                      className="h-6 w-auto object-contain"
                    />
                  </div>
                ) : (
                  <p className="text-base font-semibold text-slate-900">{config.brand.name}</p>
                )}
                <p id="field-footer-company" className="w-fit">
                  상호명: {config.company.companyName} | 대표자: {config.company.ceoName} | 사업자등록번호:{' '}
                  {config.company.businessNumber}
                </p>
                {config.company.address && (
                  <p id="field-footer-address" className="flex w-fit items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 opacity-60" /> {config.company.address}
                  </p>
                )}
                {config.company.hours && (
                  <p id="field-footer-hours" className="flex w-fit items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 opacity-60" /> {config.company.hours}
                  </p>
                )}
              </div>
              <div className="space-y-2 sm:text-right">
                <p className="text-xs font-semibold text-slate-700">고객센터 / 주문문의</p>
                {config.company.phone && (
                  <p
                    id="field-footer-phone"
                    className="flex items-center gap-1.5 text-lg font-semibold text-slate-900 sm:justify-end"
                  >
                    <Phone className="h-4 w-4" /> {config.company.phone}
                  </p>
                )}
                {config.company.instagram && (
                  <p id="field-footer-instagram" className="opacity-70">
                    Instagram {config.company.instagram}
                  </p>
                )}
              </div>
            </div>
            <div
              className={`mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-6 text-[11px] text-slate-400 ${
                onToggleStudioDrawer ? 'sm:pr-56' : ''
              }`}
            >
              <span>
                © {new Date().getFullYear()} {config.company.companyName}. All rights reserved.
              </span>
              <Link
                href="/admin01"
                className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
              >
                스토어 관리
              </Link>
            </div>
          </div>
        </footer>
      </div>

      {/* 슬라이드 장바구니 드로어 */}
      {cartDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-md flex-col bg-white text-slate-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2">
                <ShoppingCart className="h-5 w-5" style={{ color: primary }} />
                <h3 className="text-base font-semibold text-slate-900">
                  장바구니 ({totalCartCount})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCartDrawerOpen(false)}
                className="rounded-full p-2 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {cart.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center text-slate-400">
                  <ShoppingBag className="h-12 w-12 opacity-30" />
                  <p className="mt-3 text-sm font-medium text-slate-600">
                    장바구니가 비어 있습니다.
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    마음에 드는 상품을 담아 한 번에 주문해 보세요!
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {cart.map((item) => (
                    <div
                      key={item.product.id}
                      className="flex gap-3.5 rounded-2xl border border-slate-200 p-3.5"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.product.imageUrl}
                        alt={item.product.name}
                        className="h-20 w-20 shrink-0 rounded-xl object-cover bg-slate-100"
                      />
                      <div className="flex flex-1 flex-col justify-between min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <p className="line-clamp-1 text-xs font-semibold text-slate-900">
                            {item.product.name}
                          </p>
                          <button
                            type="button"
                            onClick={() => handleUpdateCartQty(item.product.id, -item.quantity)}
                            className="text-slate-400 hover:text-rose-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between pt-2">
                          <div className="inline-flex items-center rounded-lg border border-slate-200">
                            <button
                              type="button"
                              onClick={() => handleUpdateCartQty(item.product.id, -1)}
                              className="p-1.5 text-slate-600 hover:bg-slate-50"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="px-2.5 text-xs font-medium">{item.quantity}</span>
                            <button
                              type="button"
                              onClick={() => handleUpdateCartQty(item.product.id, 1)}
                              className="p-1.5 text-slate-600 hover:bg-slate-50"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>

                          <span className="text-sm font-semibold text-slate-900">
                            {(item.product.price * item.quantity).toLocaleString()}원
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {cart.length > 0 && (
              <div className="border-t border-slate-200 bg-slate-50 p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500">총 결제 예정 금액</span>
                  <span className="text-xl font-semibold text-slate-900">
                    {totalCartAmount.toLocaleString()}원
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCheckoutCart}
                  className="w-full rounded-2xl py-3.5 text-sm font-semibold text-white shadow-md transition hover:opacity-95"
                  style={{ backgroundColor: primary }}
                >
                  총 {totalCartCount}개 상품 한 번에 주문하기 →
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 장바구니 상품이 있을 때 화면 하단 플로팅 요약 바 (모바일/데스크톱 빠른 결제) */}
      {totalCartCount > 0 && !cartDrawerOpen && !selectedProduct && (
        <div className="fixed bottom-4 left-1/2 z-30 w-[calc(100%-2rem)] max-w-md -translate-x-1/2">
          <button
            type="button"
            onClick={() => setCartDrawerOpen(true)}
            className="flex w-full items-center justify-between rounded-2xl px-4 py-3 text-left text-white shadow-2xl transition hover:opacity-95"
            style={{ backgroundColor: primary }}
          >
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/20 text-xs font-extrabold">
                {totalCartCount}
              </span>
              <div>
                <p className="text-xs font-bold">장바구니에 상품이 담겨 있어요</p>
                <p className="text-[11px] text-white/85">눌러서 바로 결제 & 포인트·쿠폰 적용</p>
              </div>
            </div>
            <span className="text-sm font-extrabold">{totalCartAmount.toLocaleString()}원 →</span>
          </button>
        </div>
      )}

      {/* 상품 주문/결제 모달 (열릴 때만 지연 로드) */}
      {selectedProduct && (
        <CheckoutModal
          product={selectedProduct}
          onClose={() => {
            setSelectedProduct(null);
            setIsCartCheckout(false);
          }}
          brandName={config.brand.name}
          primaryColor={primary}
          isStudioMode={Boolean(onToggleStudioDrawer)}
          isCartOrder={isCartCheckout}
          onOrderSuccess={({ earnedPoints, earnedStamps, isCartOrder: wasCart }) => {
            if (wasCart) {
              setCart([]);
              try {
                localStorage.removeItem('gadoory_cart_v1');
              } catch {
                // ignore storage remove error
              }
            }
            setCartToast(
              `🎉 주문 완료! 스탬프 +${earnedStamps}개 · +${earnedPoints.toLocaleString()}P 자동 적립`
            );
            setTimeout(() => setCartToast(null), 4000);
          }}
        />
      )}

      {/* 단골 정식 회원가입 모달 (열릴 때만 지연 로드) */}
      {registerModalOpen && (
        <MemberRegisterModal
          isOpen={registerModalOpen}
          onClose={() => setRegisterModalOpen(false)}
          brandName={config.brand.name}
          primaryColor={primary}
          onSuccessCustomer={(cust) => setCustomerSession(cust)}
          onSwitchToLogin={() => {
            setRegisterModalOpen(false);
            setMyPageInitialView('login');
            setMyPageModalOpen(true);
          }}
        />
      )}

      {/* 단골 로그인 · 비밀번호 찾기 · 내 혜택/주문내역 모달 */}
      {myPageModalOpen && (
        <CustomerMyPageModal
          isOpen={myPageModalOpen}
          onClose={() => setMyPageModalOpen(false)}
          brandName={config.brand.name}
          primaryColor={primary}
          initialView={myPageInitialView}
          onCustomerChange={(cust) => setCustomerSession(cust)}
          onSwitchToRegister={() => {
            setMyPageModalOpen(false);
            setRegisterModalOpen(true);
          }}
        />
      )}

      {/* 메인 이벤트·공지 팝업 (관리자 팝업관리와 100% 실시간 연동!) */}
      <StorePopupModal primaryColor={primary} />
    </div>
  );
}

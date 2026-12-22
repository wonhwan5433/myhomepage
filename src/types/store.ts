export interface ProductItem {
  id: string;
  badge: string;
  categoryTag?: string;
  name: string;
  summary: string;
  description: string;
  originalPrice: number;
  price: number;
  imageUrl: string;
  inStock: boolean;
  galleryImages?: string[];
  detailImages?: string[];
  originUrl?: string;
}

export interface AboutStat {
  label: string;
  value: string;
}

export interface UspItem {
  icon: string;
  title: string;
  desc: string;
}

export interface ReviewItem {
  id: string;
  author: string;
  tag: string;
  rating: number;
  content: string;
}

export interface PhotoReviewItem {
  id: string;
  author: string;
  productName: string;
  rating: number;
  imageUrl: string;
  content: string;
  likes?: number;
  createdAt?: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export type StoreLayoutStyle = 'editorial' | 'classic' | 'showroom' | 'minimal' | 'beauty';

export interface StoreConfig {
  brand: {
    name: string;
    logoUrl?: string;
    slogan: string;
    category: string;
    layoutStyle?: StoreLayoutStyle;
    primaryColor: string;
    heroBadge: string;
    heroTitle: string;
    heroSubtitle: string;
    heroImage: string;
    ctaText: string;
    productSectionBadge?: string;
    productSectionTitle?: string;
    productSectionSubtitle?: string;
    navLabels?: {
      products?: string;
      usp?: string;
      about?: string;
      photoReviews?: string;
      community?: string;
    };
  };
  products: ProductItem[];
  sections: {
    about: {
      enabled: boolean;
      badge: string;
      title: string;
      description: string;
      imageUrl: string;
      stats: AboutStat[];
    };
    usp: {
      enabled: boolean;
      title: string;
      subtitle: string;
      items: UspItem[];
    };
    reviews: {
      enabled: boolean;
      title: string;
      subtitle: string;
      items: ReviewItem[];
    };
    photoReviews?: {
      enabled: boolean;
      badge?: string;
      title: string;
      subtitle: string;
      items: PhotoReviewItem[];
    };
    community?: {
      enabled: boolean;
      badge?: string;
      title: string;
      subtitle: string;
      enableFreeBoard: boolean;
      enableNotice: boolean;
      enableQna: boolean;
    };
    faq: {
      enabled: boolean;
      title: string;
      items: FaqItem[];
    };
  };
  company: {
    companyName: string;
    ceoName: string;
    businessNumber: string;
    phone: string;
    address: string;
    hours: string;
    instagram: string;
  };
  geo?: StoreGeoConfig;
}

export type GeoEntitySchemaType =
  | 'LocalBusiness'
  | 'Store'
  | 'Restaurant'
  | 'EducationalOrganization'
  | 'ProfessionalService';

export interface StoreGeoConfig {
  siteUrl?: string;
  entityType?: GeoEntitySchemaType;
  oneLineDefinition?: string;
  targetKeywords?: string[];
  ceoTitle?: string;
  ceoCredentials?: string[];
  ceoBooksOrCourses?: string[];
  sameAsLinks?: {
    naverBlog?: string;
    naverPlace?: string;
    youtube?: string;
    instagram?: string;
    threads?: string;
    linkedin?: string;
    pressUrl?: string;
    namuwikiOrWiki?: string;
  };
  verification?: {
    googleSiteVerification?: string;
    naverSiteVerification?: string;
    bingMsValidate?: string;
  };
  completedMissionIds?: string[];
  lastAiTestDate?: string;
}

export interface CustomerProfile {
  id: string;
  user_id?: string | null;
  name: string;
  phone: string;
  email?: string;
  gender?: 'male' | 'female' | '' | null;
  birth_date?: string | null;
  marketing_consent: boolean;
  purchase_count: number;
  total_spent: number;
  last_order_at: string | null;
  memo: string;
  created_at: string;
  tags?: string[];
  points?: number;
  stamps?: number;
  avg_cycle_days?: number | null;
  last_contacted_at?: string | null;
  coupons?: string[];
  password_hash?: string | null;
  has_password?: boolean;
}

export type OrderStatus = 'PAID' | 'SHIPPING' | 'COMPLETED' | 'CANCELLED';

export interface OrderRecord {
  id: string;
  order_number: string;
  customer_id: string;
  customer_name: string;
  customer_phone: string;
  shipping_address: string;
  product_id: string;
  product_name: string;
  quantity: number;
  amount: number;
  payment_method: string;
  status: OrderStatus;
  created_at: string;
}

export interface CrmLogRecord {
  id: string;
  segment_name: string;
  message: string;
  recipient_count: number;
  is_simulation: boolean;
  created_at: string;
  channel?: 'sms' | 'kakao' | 'email' | 'automation';
  coupon_code?: string;
  scheduled_at?: string | null;
  converted_count?: number;
  attributed_revenue?: number;
}

// ── 팝업 관리 (웹페이지 메인 팝업 <-> 관리자 팝업관리 양방향 연동) ──
export type PopupTheme = 'light' | 'emerald' | 'warm' | 'navy';

export interface PopupItem {
  id: string;
  badge: string;
  title: string;
  content: string;
  image_url: string;
  button_text: string;
  link_url: string;
  theme: PopupTheme;
  is_active: boolean;
  created_at: string;
}

// ── 게시판 관리 (공지 · 문의 · 단골 자유게시판 · 포토리뷰 <-> 웹페이지 커뮤니티 연동) ──
export type BoardPostType = 'notice' | 'inquiry' | 'free' | 'review';

export interface BoardCommentItem {
  id: string;
  author_name: string;
  content: string;
  is_admin?: boolean;
  created_at: string;
}

export interface BoardPostItem {
  id: string;
  type: BoardPostType;
  title: string;
  content: string;
  author_name: string;
  author_phone?: string;
  is_pinned: boolean;
  reply_content: string | null;
  replied_at: string | null;
  views: number;
  likes?: number;
  comments?: BoardCommentItem[];
  image_url?: string;
  rating?: number;
  product_name?: string;
  created_at: string;
}

// ── 방문·상품클릭 이벤트 & 통계 리포트 ──
export interface DailyVisitMetric {
  date: string; // YYYY-MM-DD
  visitors: number;
  pageViews: number;
  mobile: number;
  desktop: number;
}

export interface ProductClickMetric {
  productId: string;
  clicks: number;
}

export interface EnvKeysConfig {
  NEXT_PUBLIC_SUPABASE_URL: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  NEXT_PUBLIC_TOSS_CLIENT_KEY: string;
  TOSS_SECRET_KEY: string;
  SOLAPI_API_KEY: string;
  SOLAPI_API_SECRET: string;
  SOLAPI_SENDER_PHONE: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
}

export interface EnvStatusSummary {
  supabaseConnected: boolean;
  tossConnected: boolean;
  solapiConnected: boolean;
  resendConnected?: boolean;
  allConnected: boolean;
  tossMode: 'none' | 'test' | 'live';
  maskedKeys: Record<keyof EnvKeysConfig, string>;
}

// ── GDR (가두리) 사용자 이용기간 관리 & 월간 코칭 3종 콘텐츠 타입 ──
export type GdrPlanTier = 'free' | 'standard';
export type GdrStoreStatus = 'active' | 'suspended';
export type GdrMembershipState =
  | 'active'
  | 'upcoming'
  | 'expired'
  | 'suspended'
  | 'unlinked'
  | 'instructor_preview';

export interface GdrStoreRecord {
  id: string;
  user_id?: string | null;
  store_code: string; // 예: a1, a2, a3
  store_name: string;
  category: string;
  owner_name: string;
  owner_phone: string;
  owner_email: string;
  store_key: string; // 예: gdr_live_a1_...
  cohort?: string; // 예: 일반 사용자 / 월간 멤버십
  start_date?: string; // YYYY-MM-DD (이용 시작일)
  end_date?: string; // YYYY-MM-DD (이용 종료일)
  membership_state?: GdrMembershipState;
  days_remaining?: number | null;
  plan: GdrPlanTier;
  monthly_fee: number;
  customer_limit: number;
  customer_count: number;
  sms_credits: number;
  daily_sms_limit: number;
  status: GdrStoreStatus;
  created_at: string;
}

export interface GdrMonthlyEventItem {
  id: string;
  month_label: string; // 예: 11월 시즌 / 12월 연말 특수
  d_day_tag: string; // 예: 2주 전 사전발송 추천 / 매월 1일 정기
  target_segment: string; // 예: VIP 단골 / 60일 미방문 고객 / 전체 단골
  title: string;
  sms_template: string;
  tip: string;
  is_published: boolean;
  created_at: string;
}

export type GdrMarketingPostCategory = 'technique' | 'news';

export interface GdrMarketingPostItem {
  id: string;
  category: GdrMarketingPostCategory; // 'technique': 고객관리 테크닉 | 'news': 마케팅 뉴스
  title: string;
  summary: string;
  content: string;
  is_pinned: boolean;
  created_at: string;
}

export interface GdrCreditLog {
  id: string;
  store_id: string;
  store_name: string;
  delta: number;
  balance_after: number;
  reason: string;
  created_at: string;
}

export interface GdrCrmCopyTemplateItem {
  id: string;
  title: string;
  subjectTemplate: string;
  bodyTemplate: string;
}

export interface GdrCrmCopyVault {
  unlocked: boolean;
  situationTemplates: Record<string, GdrCrmCopyTemplateItem[]>;
  automationSamples: Record<string, string>;
}

export interface GdrWalletSummary {
  connected: boolean;
  hubUrl: string;
  storeKey?: string;
  brandName?: string;
  membershipState?: GdrMembershipState;
  isUnlocked?: boolean;
  isInstructorWorkspace?: boolean;
  store?: Pick<
    GdrStoreRecord,
    | 'store_code'
    | 'store_name'
    | 'owner_name'
    | 'cohort'
    | 'start_date'
    | 'end_date'
    | 'membership_state'
    | 'days_remaining'
    | 'plan'
    | 'monthly_fee'
    | 'customer_limit'
    | 'customer_count'
    | 'sms_credits'
    | 'daily_sms_limit'
    | 'status'
  >;
  monthlyEvents?: GdrMonthlyEventItem[];
  marketingPosts?: GdrMarketingPostItem[];
  crmCopyVault?: GdrCrmCopyVault | null;
  error?: string;
}


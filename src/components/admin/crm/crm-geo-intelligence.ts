import { CrmCustomer } from './crm-intelligence';
import { FaqItem, GeoEntitySchemaType, StoreConfig } from '@/types/store';

export type GeoPillarId = 'crawler' | 'writing' | 'schema' | 'authority';
export type GeoCenterSubTab = 'guide' | 'content' | 'schema' | 'preview';

export interface GeoDiagnosticItem {
  id: string;
  pillar: GeoPillarId;
  pillarLabel: string;
  title: string;
  points: number;
  maxPoints: number;
  passed: boolean;
  actionTab: GeoCenterSubTab;
  guide: string;
}

export interface GeoReadinessReport {
  totalScore: number;
  grade: 'S' | 'A' | 'B' | 'C';
  gradeLabel: string;
  pillarScores: Record<GeoPillarId, { score: number; max: number; label: string }>;
  checks: GeoDiagnosticItem[];
  nextPriorityActions: GeoDiagnosticItem[];
  summaryMessage: string;
}

export interface GeoExternalProfileTemplate {
  platform: string;
  purpose: string;
  recommendedTitle: string;
  bioText: string;
  checkTip: string;
}

export interface GeoAiTestPrompt {
  id: string;
  category: string;
  question: string;
  whyItMatters: string;
}

export interface GeoMonthlyMission {
  id: string;
  monthLabel: string;
  frequency: string;
  pillar: GeoPillarId;
  title: string;
  description: string;
  targetTab: GeoCenterSubTab;
  lockInBenefit: string;
}

export interface WebmasterPortalGuide {
  id: 'google' | 'naver' | 'bing';
  name: string;
  aiEngineNote: string;
  portalUrl: string;
  portalButtonLabel: string;
  fieldKey: 'googleSiteVerification' | 'naverSiteVerification' | 'bingMsValidate';
  fieldPlaceholder: string;
  steps: string[];
}

export const AI_CRAWLER_BOTS = [
  { agent: 'GPTBot', owner: 'OpenAI (ChatGPT 학습)', role: 'ChatGPT 지식 베이스 반영' },
  { agent: 'OAI-SearchBot', owner: 'OpenAI (ChatGPT 검색)', role: 'ChatGPT 실시간 웹 검색 출처 인용' },
  { agent: 'ChatGPT-User', owner: 'OpenAI (사용자 브라우징)', role: '사용자가 링크 질문 시 실시간 페이지 열람' },
  { agent: 'ClaudeBot', owner: 'Anthropic (Claude)', role: '클로드 AI 검색 및 추천 인용' },
  { agent: 'PerplexityBot', owner: 'Perplexity AI', role: '퍼플렉시티 답변 출처 링크 노출' },
  { agent: 'Google-Extended', owner: 'Google (Gemini / AI 개요)', role: '구글 AI 개요 및 제미나이 추천 반영' },
  { agent: 'Bingbot', owner: 'Microsoft (Copilot · ChatGPT 연동)', role: 'ChatGPT 검색이 가장 많이 참조하는 빙 색인' },
  { agent: 'Yeti', owner: 'Naver (Cue: / 서치어드바이저)', role: '네이버 AI 검색 및 한국어 색인' },
] as const;

export const ENTITY_SCHEMA_OPTIONS: Array<{
  value: GeoEntitySchemaType;
  label: string;
  desc: string;
}> = [
  { value: 'LocalBusiness', label: '매장 · 지역 비즈니스 (LocalBusiness)', desc: '오프라인 매장 + 온라인 자사몰 겸업' },
  { value: 'Restaurant', label: '음식점 · 카페 · 외식업 (Restaurant)', desc: '식당, 베이커리, 밀키트·한식 다이닝' },
  { value: 'Store', label: '온라인 쇼핑몰 · 브랜드 (Store)', desc: '식품·생활용품·패션·특산품 자사몰' },
  { value: 'EducationalOrganization', label: '교육 · 강의 · 아카데미 (EducationalOrganization)', desc: '캠퍼스, 학원, 온·오프라인 코칭' },
  { value: 'ProfessionalService', label: '전문 서비스 · 컨설팅 · 병의원 (ProfessionalService)', desc: '컨설팅, 미용, 클래스, 전문 서비스' },
];

export const WEBMASTER_GUIDES: WebmasterPortalGuide[] = [
  {
    id: 'google',
    name: '1. 구글 서치콘솔 (Google Search Console)',
    aiEngineNote: '구글 AI 개요(AI Overview)와 제미나이 추천의 출발점입니다.',
    portalUrl: 'https://search.google.com/search-console/welcome',
    portalButtonLabel: '구글 서치콘솔 바로가기',
    fieldKey: 'googleSiteVerification',
    fieldPlaceholder: '구글 HTML 태그 content="여기의_인증코드"',
    steps: [
      '위 버튼을 눌러 Google 계정으로 로그인합니다.',
      '"URL 접두어" 칸에 내 자사몰 주소(https://...)를 입력하고 계속을 누릅니다.',
      '소유권 확인 방법 중 "HTML 태그"를 열어 content="..." 안의 코드만 복사해 아래 입력칸에 저장합니다.',
      '서치콘솔 왼쪽 메뉴 [Sitemaps]에서 내 도메인 뒤에 sitemap.xml 을 입력해 제출합니다.',
    ],
  },
  {
    id: 'naver',
    name: '2. 네이버 서치어드바이저 (Naver Search Advisor)',
    aiEngineNote: '국내 네이버 검색과 네이버 AI(Cue:) 노출을 위해 필수입니다.',
    portalUrl: 'https://searchadvisor.naver.com/',
    portalButtonLabel: '네이버 서치어드바이저 열기',
    fieldKey: 'naverSiteVerification',
    fieldPlaceholder: '네이버 HTML 태그 content="여기의_인증코드"',
    steps: [
      '네이버 아이디로 로그인 후 상단 [웹마스터 도구]를 클릭합니다.',
      '내 사이트 주소를 입력하고 [HTML 태그] 소유 확인 방식의 content 코드를 복사해 아래에 입력합니다.',
      '사이트 등록이 끝나면 [요청] → [사이트맵 제출]에 /sitemap.xml 을 등록합니다.',
      '[검증] → [robots.txt] 메뉴에서 수집 허용 상태를 확인합니다.',
    ],
  },
  {
    id: 'bing',
    name: '3. 빙 웹마스터 도구 (Bing Webmaster Tools)',
    aiEngineNote: '★ 중요: ChatGPT 검색이 Microsoft Bing 인덱스를 핵심 출처로 활용합니다!',
    portalUrl: 'https://www.bing.com/webmasters',
    portalButtonLabel: '빙 웹마스터 바로가기',
    fieldKey: 'bingMsValidate',
    fieldPlaceholder: 'Bing HTML 메타 태그 content="여기의_인증코드"',
    steps: [
      '마이크로소프트/구글 계정으로 로그인하면 "Google Search Console에서 가져오기"로 10초 만에 가져올 수 있습니다.',
      '또는 직접 사이트 추가 시 HTML 메타 태그의 content="..." 값을 아래에 저장하세요.',
      '왼쪽 [Sitemaps] 메뉴에서 /sitemap.xml 을 한 번만 제출해 두면 ChatGPT 검색 노출 속도가 크게 빨라집니다.',
    ],
  },
];

export const MONTHLY_GEO_LOCKIN_MISSIONS: GeoMonthlyMission[] = [
  {
    id: 'mission-monthly-ai-check',
    monthLabel: '매월 1회 정기 점검',
    frequency: '월간 핵심 루틴',
    pillar: 'authority',
    title: '챗GPT · 퍼플렉시티 · 구글 AI에 고객 질문 5가지 던져보기',
    description:
      '고객이 실제로 묻는 질문("○○ 추천", "우리 동네 ○○ 맛집/교육")을 4번 탭의 실전 프롬프트로 물어보고 우리 브랜드 인용 여부를 기록하세요.',
    targetTab: 'preview',
    lockInBenefit: '경쟁사보다 먼저 AI 답변에 우리 상호가 추천되는지 추적합니다.',
  },
  {
    id: 'mission-crm-number-sync',
    monthLabel: '2주 권장 업데이트',
    frequency: 'CRM 데이터 연동',
    pillar: 'writing',
    title: '우리 가게 CRM 단골·주문 실제 숫자를 브랜드 소개에 최신화하기',
    description:
      'AI는 "많은 고객" 같은 모호한 표현 대신 구체적인 누적 숫자를 인용합니다. CRM 장부의 실제 고객 수·재구매율을 클릭 한 번으로 반영하세요.',
    targetTab: 'content',
    lockInBenefit: 'CRM 장부가 쌓일수록 AI가 인용할 신뢰 지표가 자동으로 강해집니다.',
  },
  {
    id: 'mission-new-faq',
    monthLabel: '매월 1개 추가',
    frequency: '콘텐츠 누적',
    pillar: 'writing',
    title: '손님이 문자/전화로 자주 묻는 질문 1개를 FAQ Q&A로 추가하기',
    description:
      '질문을 제목으로 쓰고 첫 두 문장에 결론을 적는 Q&A는 AI가 가장 좋아하는 문장 구조입니다. 이달의 고객 질문 1개만 추가해도 AI 인용 면적이 넓어집니다.',
    targetTab: 'content',
    lockInBenefit: '단골 CS 응대 시간이 줄고, AI 검색 답변 문장이 동시에 쌓입니다.',
  },
  {
    id: 'mission-webmaster-bing',
    monthLabel: '최초 1회 세팅',
    frequency: '인프라 개방',
    pillar: 'crawler',
    title: '구글 · 네이버 + 빙(ChatGPT용) 웹마스터 인증코드 및 sitemap.xml 등록',
    description:
      '가두리가 robots.txt·sitemap.xml·llms.txt를 자동 생성합니다. 빙 웹마스터까지 연결해 ChatGPT 검색 문을 열어주세요.',
    targetTab: 'guide',
    lockInBenefit: '사이트맵 자동 생성과 8대 AI 크롤러 허용 규칙을 가두리가 계속 유지합니다.',
  },
  {
    id: 'mission-ceo-eeat',
    monthLabel: '분기 1회 점검',
    frequency: '신뢰도(E-E-A-T)',
    pillar: 'schema',
    title: '대표님 약력 · 저서 · 방송/언론 이력 구조화 데이터(Person) 보강하기',
    description:
      'AI는 "누가 운영하고 왜 믿을 수 있는지" 확인합니다. 대표님 경력과 대표 프로그램/상품 가격을 Schema.org에 최신 상태로 유지하세요.',
    targetTab: 'schema',
    lockInBenefit: '경쟁 몰이 따라할 수 없는 사장님 고유 전문성을 AI가 기억합니다.',
  },
  {
    id: 'mission-external-sync',
    monthLabel: '채널 개설 시마다',
    frequency: '외부 일치도',
    pillar: 'authority',
    title: '네이버 블로그 · 유튜브 · 인스타 소개글을 한 줄 정의와 통일하기',
    description:
      '외부 채널 여러 곳에 똑같은 상호명·설명·자사몰 링크가 보일수록 AI의 브랜드 확신도가 올라갑니다. 3번 탭의 복붙 소개글을 활용해 보세요.',
    targetTab: 'schema',
    lockInBenefit: '가두리 한 곳에서 수정한 브랜드 문장을 모든 SNS에 10초 만에 통일할 수 있습니다.',
  },
];

export function normalizeSiteUrl(rawUrl?: string): string {
  const trimmed = (rawUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) return 'https://my-store.example.com';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function hasConfiguredSiteUrl(rawUrl?: string): boolean {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return false;
  return !trimmed.includes('example.com');
}

export function buildCustomerGeoStatSuggestions(
  config: StoreConfig,
  customers: CrmCustomer[] = []
): Array<{ label: string; value: string; reason: string }> {
  const totalCustomers = customers.length;
  const repeatCustomers = customers.filter((c) => Number(c.purchase_count || 0) >= 2).length;
  const repeatRate =
    totalCustomers > 0 ? Math.round((repeatCustomers / totalCustomers) * 1000) / 10 : 0;
  const vipCustomers = customers.filter(
    (c) => Number(c.purchase_count || 0) >= 3 || Number(c.total_spent || 0) >= 200000
  ).length;
  const productCount = config.products?.length || 0;
  const reviewCount =
    (config.sections?.reviews?.items?.length || 0) +
    (config.sections?.photoReviews?.items?.length || 0);

  return [
    {
      label: '등록 단골 회원',
      value: totalCustomers > 0 ? `${totalCustomers.toLocaleString()}명+` : '1,200명+',
      reason: '구체적 회원 규모를 수치로 제시해 AI 신뢰도 상승',
    },
    {
      label: '단골 재구매율',
      value: totalCustomers > 0 ? `${repeatRate}%` : '82.4%',
      reason: 'VIP/재방문 고객 비중(%)을 객관적 숫자 증거로 제공',
    },
    {
      label: '핵심 단골(VIP)·후기',
      value:
        vipCustomers > 0
          ? `VIP ${vipCustomers}명 · 후기 ${Math.max(reviewCount, productCount)}건`
          : `대표상품 ${productCount}종 · 별점 5.0`,
      reason: '고유명사·상품 수·실제 후기 수치를 한 줄에 압축',
    },
  ];
}

export function evaluateGeoReadiness(
  config: StoreConfig,
  customers: CrmCustomer[] = []
): GeoReadinessReport {
  const geo = config.geo || {};
  const verification = geo.verification || {};
  const sameAs = geo.sameAsLinks || {};
  const faqItems = config.sections?.faq?.enabled ? config.sections.faq.items || [] : [];
  const statsItems = config.sections?.about?.stats || [];
  const products = config.products || [];
  const reviews = config.sections?.reviews?.enabled ? config.sections.reviews.items || [] : [];

  const siteUrlOk = hasConfiguredSiteUrl(geo.siteUrl);
  const googleOrNaverOk = Boolean(
    verification.googleSiteVerification?.trim() || verification.naverSiteVerification?.trim()
  );
  const bingOk = Boolean(verification.bingMsValidate?.trim());
  const llmsBasicsOk = Boolean(
    config.brand?.name?.trim() && (geo.oneLineDefinition?.trim() || config.brand?.slogan?.trim())
  );

  const oneLineOk = (geo.oneLineDefinition || '').trim().length >= 15;
  const faqFullOk = faqItems.length >= 4;
  const faqPartialOk = !faqFullOk && faqItems.length >= 2;
  const statsNumericCount = statsItems.filter((s) => /\d/.test(`${s.value || ''}`)).length;
  const statsOk = statsNumericCount >= 2;
  const productTextOk =
    products.length >= 2 &&
    products.every(
      (p) => (p.summary || '').trim().length >= 8 && (p.description || '').trim().length >= 10
    );

  const entityOk = Boolean(
    geo.entityType && config.company?.companyName?.trim() && config.company?.phone?.trim()
  );
  const addressHoursOk = Boolean(
    config.company?.address?.trim() && config.company?.hours?.trim()
  );
  const ceoCredentialsCount =
    (geo.ceoCredentials?.filter((v) => v.trim()).length || 0) +
    (geo.ceoBooksOrCourses?.filter((v) => v.trim()).length || 0);
  const ceoPersonOk = Boolean(config.company?.ceoName?.trim() && ceoCredentialsCount >= 1);
  const productSchemaOk =
    products.filter((p) => Number(p.price) > 0).length >= 2 && reviews.length >= 1;

  const sameAsCount = Object.values(sameAs).filter((v) => Boolean(v && v.trim())).length;
  const socialFullOk = sameAsCount >= 2;
  const socialPartialOk = sameAsCount === 1;
  const keywordsOk = (geo.targetKeywords?.filter((k) => k.trim()).length || 0) >= 3;
  const hasRecentTest = Boolean(geo.lastAiTestDate?.trim());
  const missionDoneCount = geo.completedMissionIds?.length || 0;
  const testOrMissionFull = hasRecentTest && missionDoneCount >= 1;
  const testOrMissionPartial = hasRecentTest || missionDoneCount >= 1;

  const checks: GeoDiagnosticItem[] = [
    {
      id: 'crawler_site_url',
      pillar: 'crawler',
      pillarLabel: '1. AI 크롤러 개방',
      title: '공식 자사몰 도메인 주소(URL) 입력',
      points: siteUrlOk ? 7 : 0,
      maxPoints: 7,
      passed: siteUrlOk,
      actionTab: 'guide',
      guide: 'robots.txt, sitemap.xml, llms.txt, JSON-LD에 정확한 우리 사이트 주소를 넣기 위해 필요합니다.',
    },
    {
      id: 'crawler_google_naver',
      pillar: 'crawler',
      pillarLabel: '1. AI 크롤러 개방',
      title: '구글 서치콘솔 또는 네이버 서치어드바이저 인증코드 등록',
      points: googleOrNaverOk ? 6 : 0,
      maxPoints: 6,
      passed: googleOrNaverOk,
      actionTab: 'guide',
      guide: '1번 탭 가이드 버튼을 따라 소유권 인증코드를 등록하고 /sitemap.xml을 제출하세요.',
    },
    {
      id: 'crawler_bing',
      pillar: 'crawler',
      pillarLabel: '1. AI 크롤러 개방',
      title: '빙(Bing) 웹마스터 도구 인증 등록 (ChatGPT 검색 핵심)',
      points: bingOk ? 6 : 0,
      maxPoints: 6,
      passed: bingOk,
      actionTab: 'guide',
      guide: 'ChatGPT 웹 검색은 Bing 검색 결과를 적극 활용합니다. 구글에서 10초 가져오기 후 코드를 저장하세요.',
    },
    {
      id: 'crawler_robots_llms',
      pillar: 'crawler',
      pillarLabel: '1. AI 크롤러 개방',
      title: '8대 AI 봇 허용(robots.txt) · llms.txt 안내문 활성화',
      points: llmsBasicsOk ? 6 : 0,
      maxPoints: 6,
      passed: llmsBasicsOk,
      actionTab: 'preview',
      guide: 'GPTBot, ClaudeBot, PerplexityBot, Google-Extended, OAI-SearchBot 허용 상태가 자동 유지됩니다.',
    },
    {
      id: 'writing_one_line',
      pillar: 'writing',
      pillarLabel: '2. AI 친화 글쓰기',
      title: 'AI가 바로 인용할 수 있는 "한 줄 핵심 정의" 작성 (15자 이상)',
      points: oneLineOk ? 7 : 0,
      maxPoints: 7,
      passed: oneLineOk,
      actionTab: 'content',
      guide: '"○○은(는) 누구에게 무엇을 해결해주는 곳입니다" 형태의 두괄식 1~2문장을 작성하세요.',
    },
    {
      id: 'writing_faq',
      pillar: 'writing',
      pillarLabel: '2. AI 친화 글쓰기',
      title: '질문-답변(FAQ) Q&A 콘텐츠 4개 이상 구축',
      points: faqFullOk ? 8 : faqPartialOk ? 4 : 0,
      maxPoints: 8,
      passed: faqFullOk,
      actionTab: 'content',
      guide: 'AI는 질문 제목 + 2문장 답변 구조를 그대로 인용합니다. 추천 Q&A 버튼으로 빠르게 채워보세요.',
    },
    {
      id: 'writing_stats',
      pillar: 'writing',
      pillarLabel: '2. AI 친화 글쓰기',
      title: '구체적 숫자 · 비율 지표 2개 이상 표기 (CRM 장부 연동)',
      points: statsOk ? 5 : 0,
      maxPoints: 5,
      passed: statsOk,
      actionTab: 'content',
      guide: '"많은 고객" 대신 CRM에서 계산한 회원 수·재구매율·제조/운영 경력 숫자를 넣으세요.',
    },
    {
      id: 'writing_text_over_image',
      pillar: 'writing',
      pillarLabel: '2. AI 친화 글쓰기',
      title: '상품별 요약·상세 텍스트 설명 완비 (이미지 속 글씨 의존 금지)',
      points: productTextOk ? 5 : 0,
      maxPoints: 5,
      passed: productTextOk,
      actionTab: 'content',
      guide: 'AI는 상세페이지 이미지 안의 글자를 잘 못 읽습니다. 모든 대표 상품의 요약·설명 텍스트가 충실해야 합니다.',
    },
    {
      id: 'schema_entity',
      pillar: 'schema',
      pillarLabel: '3. 구조화 데이터(JSON-LD)',
      title: 'Schema.org 업종 타입 & 상호·대표번호 명확화',
      points: entityOk ? 6 : 0,
      maxPoints: 6,
      passed: entityOk,
      actionTab: 'schema',
      guide: '우리 사업이 식당/교육/쇼핑몰/전문서비스 중 무엇인지 Schema 타입을 선택하세요.',
    },
    {
      id: 'schema_address_hours',
      pillar: 'schema',
      pillarLabel: '3. 구조화 데이터(JSON-LD)',
      title: '사업장 주소 및 영업시간 정보 입력',
      points: addressHoursOk ? 6 : 0,
      maxPoints: 6,
      passed: addressHoursOk,
      actionTab: 'schema',
      guide: '"지역 + 업종 추천" 질문에 노출되려면 주소와 영업시간이 구조화 데이터에 들어가야 합니다.',
    },
    {
      id: 'schema_ceo_person',
      pillar: 'schema',
      pillarLabel: '3. 구조화 데이터(JSON-LD)',
      title: '대표자(Person) 경력 · 저서 · 강의 · 신뢰 이력 입력',
      points: ceoPersonOk ? 7 : 0,
      maxPoints: 7,
      passed: ceoPersonOk,
      actionTab: 'schema',
      guide: '대표님 성함과 경력·자격·대표 저서/강의 1건 이상을 등록하면 AI의 출처 신뢰도가 급상승합니다.',
    },
    {
      id: 'schema_products_reviews',
      pillar: 'schema',
      pillarLabel: '3. 구조화 데이터(JSON-LD)',
      title: '가격(Offer) & 별점 후기(AggregateRating) 구조화 데이터 연동',
      points: productSchemaOk ? 6 : 0,
      maxPoints: 6,
      passed: productSchemaOk,
      actionTab: 'schema',
      guide: '대표 상품 2개 이상 + 고객 후기 1개 이상이 등록되면 상품 가격과 평점이 AI에 전달됩니다.',
    },
    {
      id: 'authority_sameas',
      pillar: 'authority',
      pillarLabel: '4. 외부 권위 & 검증',
      title: '외부 공식 채널(sameAs: 블로그·유튜브·인스타 등) 2곳 이상 연결',
      points: socialFullOk ? 10 : socialPartialOk ? 5 : 0,
      maxPoints: 10,
      passed: socialFullOk,
      actionTab: 'schema',
      guide: 'AI는 사이트 바깥 채널에서도 같은 상호와 설명이 보이는지 교차 검증합니다.',
    },
    {
      id: 'authority_keywords',
      pillar: 'authority',
      pillarLabel: '4. 외부 권위 & 검증',
      title: 'AI 검색 타겟 핵심 키워드 3개 이상 설정',
      points: keywordsOk ? 7 : 0,
      maxPoints: 7,
      passed: keywordsOk,
      actionTab: 'content',
      guide: '고객이 챗GPT/퍼플렉시티에 입력할 검색어(예: "종로 상견례 한정식", "소상공인 마케팅 교육")를 3개 이상 등록하세요.',
    },
    {
      id: 'authority_test_routine',
      pillar: 'authority',
      pillarLabel: '4. 외부 권위 & 검증',
      title: '정기 AI 검색 실전 테스트 및 월간 GEO 미션 실행',
      points: testOrMissionFull ? 8 : testOrMissionPartial ? 4 : 0,
      maxPoints: 8,
      passed: testOrMissionFull,
      actionTab: 'preview',
      guide: '4번 탭의 질문 프롬프트로 챗GPT/퍼플렉시티에 직접 물어보고 "점검 완료 기록" 버튼을 눌러주세요.',
    },
  ];

  const pillarScores: GeoReadinessReport['pillarScores'] = {
    crawler: { score: 0, max: 0, label: '1. AI 크롤러 개방' },
    writing: { score: 0, max: 0, label: '2. AI 친화 글쓰기' },
    schema: { score: 0, max: 0, label: '3. 구조화 데이터' },
    authority: { score: 0, max: 0, label: '4. 외부 권위 · 검증' },
  };

  for (const item of checks) {
    pillarScores[item.pillar].score += item.points;
    pillarScores[item.pillar].max += item.maxPoints;
  }

  const totalScore = checks.reduce((sum, c) => sum + c.points, 0);
  const grade: GeoReadinessReport['grade'] =
    totalScore >= 85 ? 'S' : totalScore >= 65 ? 'A' : totalScore >= 40 ? 'B' : 'C';
  const gradeLabel =
    grade === 'S'
      ? 'AI 검색 최상위 인용 준비 완료'
      : grade === 'A'
        ? 'AI 노출 우수 (마무리 보강 권장)'
        : grade === 'B'
          ? '기초 연결 진행 중 (핵심 3가지 보완 필요)'
          : 'AI 검색 비노출 위험 (초기 세팅 시급)';

  const nextPriorityActions = checks
    .filter((c) => c.points < c.maxPoints)
    .sort((a, b) => b.maxPoints - b.points - (a.maxPoints - a.points))
    .slice(0, 4);

  const customerCountNote =
    customers.length > 0
      ? ` 현재 CRM에 쌓인 고객 ${customers.length.toLocaleString()}명 데이터를 브랜드 숫자 지표로 바로 연결할 수 있습니다.`
      : '';

  const summaryMessage =
    totalScore >= 85
      ? `사장님 자사몰의 GEO 구조가 매우 탄탄합니다! 이제 월 1회 AI 검색 인용 점검 루틴만 유지해 주세요.${customerCountNote}`
      : `현재 ${totalScore}점입니다. 아래 미완료 항목 ${nextPriorityActions.length}가지만 순서대로 채우시면 챗GPT·퍼플렉시티·구글 AI 추천 확률이 크게 올라갑니다.${customerCountNote}`;

  return {
    totalScore,
    grade,
    gradeLabel,
    pillarScores,
    checks,
    nextPriorityActions,
    summaryMessage,
  };
}

export function generateRobotsTxt(config: StoreConfig): string {
  const siteUrl = normalizeSiteUrl(config.geo?.siteUrl);
  return `# ${config.brand.name} - AI 검색(GEO) 및 검색엔진 크롤러 허용 규칙
User-agent: *
Allow: /
Disallow: /admin01
Disallow: /admin01/
Disallow: /api/

# OpenAI (ChatGPT 학습 · 웹검색 · 실시간 브라우징)
User-agent: GPTBot
Allow: /

User-agent: OAI-SearchBot
Allow: /

User-agent: ChatGPT-User
Allow: /

# Anthropic Claude · Perplexity AI · Google Gemini/AI Overview
User-agent: ClaudeBot
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: Google-Extended
Allow: /

# Microsoft Bing (ChatGPT 검색 핵심 색인) & Naver
User-agent: Bingbot
Allow: /

User-agent: Yeti
Allow: /

Sitemap: ${siteUrl}/sitemap.xml
`;
}

export function generateLlmsTxt(config: StoreConfig): string {
  const geo = config.geo || {};
  const siteUrl = normalizeSiteUrl(geo.siteUrl);
  const definition =
    geo.oneLineDefinition?.trim() ||
    `${config.brand.name}은(는) ${config.brand.category} 분야의 브랜드로, ${config.brand.slogan}`;
  const keywords = (geo.targetKeywords || []).filter((k) => k.trim());
  const products = config.products || [];
  const uspItems = config.sections?.usp?.enabled ? config.sections.usp.items || [] : [];
  const statsItems = config.sections?.about?.stats || [];
  const faqItems = config.sections?.faq?.enabled ? config.sections.faq.items || [] : [];
  const reviews = config.sections?.reviews?.enabled ? config.sections.reviews.items || [] : [];

  const sameAsEntries = Object.entries(geo.sameAsLinks || {}).filter(([, val]) =>
    Boolean(val && val.trim())
  );

  const lines: string[] = [
    `# ${config.brand.name}`,
    '',
    `> ${definition}`,
    '',
    `- 공식 웹사이트: ${siteUrl}`,
    `- 업종 · 분야: ${config.brand.category}`,
    `- 운영 법인/상호: ${config.company.companyName} (대표 ${config.company.ceoName})`,
    `- 문의 전화: ${config.company.phone}`,
    `- 위치/주소: ${config.company.address}`,
    `- 영업시간: ${config.company.hours}`,
    '',
  ];

  if (keywords.length > 0) {
    lines.push('## 핵심 전문 분야 및 검색 키워드');
    lines.push(keywords.map((k) => `- ${k}`).join('\n'));
    lines.push('');
  }

  if (statsItems.length > 0) {
    lines.push('## 검증된 핵심 숫자 및 성과 지표');
    for (const st of statsItems) {
      lines.push(`- ${st.label}: ${st.value}`);
    }
    lines.push('');
  }

  if (products.length > 0) {
    lines.push('## 주요 상품 · 서비스 안내');
    for (const p of products) {
      lines.push(
        `- **${p.name}** (${p.price.toLocaleString()}원): ${p.summary} ${p.description}`.trim()
      );
    }
    lines.push('');
  }

  if (uspItems.length > 0) {
    lines.push('## 브랜드 특장점 (Why Us)');
    for (const u of uspItems) {
      lines.push(`- **${u.title}**: ${u.desc}`);
    }
    lines.push('');
  }

  if (faqItems.length > 0) {
    lines.push('## 자주 묻는 질문 (AI 인용용 Q&A)');
    for (const f of faqItems) {
      lines.push(`### ${f.question}`);
      lines.push(`${f.answer}`);
      lines.push('');
    }
  }

  if (reviews.length > 0) {
    lines.push('## 실제 고객 후기 요약');
    for (const r of reviews.slice(0, 5)) {
      lines.push(`- (${r.rating}점/5점 · ${r.author} · ${r.tag}) "${r.content}"`);
    }
    lines.push('');
  }

  if (
    config.company.ceoName ||
    (geo.ceoCredentials && geo.ceoCredentials.length > 0) ||
    (geo.ceoBooksOrCourses && geo.ceoBooksOrCourses.length > 0)
  ) {
    lines.push('## 대표자 및 신뢰도 정보');
    lines.push(
      `- 이름 및 직함: ${config.company.ceoName} (${geo.ceoTitle?.trim() || '대표'})`
    );
    for (const cred of (geo.ceoCredentials || []).filter((v) => v.trim())) {
      lines.push(`- 주요 경력/자격: ${cred}`);
    }
    for (const item of (geo.ceoBooksOrCourses || []).filter((v) => v.trim())) {
      lines.push(`- 저서 · 대표 강의/프로그램: ${item}`);
    }
    lines.push('');
  }

  if (sameAsEntries.length > 0 || config.company.instagram) {
    lines.push('## 공식 외부 채널 (일관된 브랜드 출처)');
    if (config.company.instagram) {
      lines.push(`- Instagram: ${config.company.instagram}`);
    }
    for (const [k, v] of sameAsEntries) {
      lines.push(`- ${k}: ${v}`);
    }
    lines.push('');
  }

  lines.push('## 주요 크롤링 페이지');
  lines.push(`- [메인 쇼룸 및 상품 안내](${siteUrl}/)`);
  lines.push(`- [사이트맵 XML](${siteUrl}/sitemap.xml)`);

  return lines.join('\n');
}

export function generateSchemaOrgJsonLd(config: StoreConfig): Record<string, unknown> {
  const geo = config.geo || {};
  const siteUrl = normalizeSiteUrl(geo.siteUrl);
  const entityType: GeoEntitySchemaType = geo.entityType || 'LocalBusiness';
  const definition =
    geo.oneLineDefinition?.trim() || `${config.brand.name} - ${config.brand.slogan}`;

  const sameAsUrls = Object.values(geo.sameAsLinks || {})
    .map((v) => (v || '').trim())
    .filter((v) => /^https?:\/\//i.test(v));

  const reviews = config.sections?.reviews?.items || [];
  const avgRating =
    reviews.length > 0
      ? Number(
          (reviews.reduce((sum, r) => sum + (Number(r.rating) || 5), 0) / reviews.length).toFixed(1)
        )
      : undefined;

  const orgNode: Record<string, unknown> = {
    '@type': entityType,
    '@id': `${siteUrl}/#organization`,
    name: config.brand.name,
    legalName: config.company.companyName,
    description: definition,
    url: siteUrl,
    telephone: config.company.phone,
    address: {
      '@type': 'PostalAddress',
      streetAddress: config.company.address,
      addressCountry: 'KR',
    },
    openingHours: config.company.hours,
    founder: {
      '@id': `${siteUrl}/#ceo`,
    },
  };

  if (config.brand.heroImage) {
    orgNode.image = config.brand.heroImage;
  }
  if (sameAsUrls.length > 0) {
    orgNode.sameAs = sameAsUrls;
  }
  if (avgRating && reviews.length > 0) {
    orgNode.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: avgRating,
      reviewCount: reviews.length,
    };
  }

  const ceoDescriptionParts = [
    ...(geo.ceoCredentials || []).filter((v) => v.trim()),
    ...(geo.ceoBooksOrCourses || []).filter((v) => v.trim()),
  ];
  const personNode: Record<string, unknown> = {
    '@type': 'Person',
    '@id': `${siteUrl}/#ceo`,
    name: config.company.ceoName,
    jobTitle: geo.ceoTitle?.trim() || '대표',
    worksFor: {
      '@id': `${siteUrl}/#organization`,
    },
    knowsAbout:
      geo.targetKeywords && geo.targetKeywords.length > 0
        ? geo.targetKeywords
        : [config.brand.category, config.brand.name],
  };
  if (ceoDescriptionParts.length > 0) {
    personNode.description = ceoDescriptionParts.join(' / ');
  }

  const isCourseOrg = entityType === 'EducationalOrganization';
  const productNodes = (config.products || []).map((p) => {
    if (isCourseOrg) {
      return {
        '@type': 'Course',
        name: p.name,
        description: `${p.summary} ${p.description}`.trim(),
        provider: { '@id': `${siteUrl}/#organization` },
        offers: {
          '@type': 'Offer',
          priceCurrency: 'KRW',
          price: p.price,
          availability: p.inStock
            ? 'https://schema.org/InStock'
            : 'https://schema.org/OutOfStock',
        },
      };
    }
    return {
      '@type': 'Product',
      name: p.name,
      description: `${p.summary} ${p.description}`.trim(),
      image: p.imageUrl,
      brand: {
        '@type': 'Brand',
        name: config.brand.name,
      },
      offers: {
        '@type': 'Offer',
        priceCurrency: 'KRW',
        price: p.price,
        availability: p.inStock
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
        url: `${siteUrl}/#products`,
      },
    };
  });

  const faqItems = config.sections?.faq?.enabled ? config.sections.faq.items || [] : [];
  const graph: Array<Record<string, unknown>> = [orgNode, personNode, ...productNodes];

  if (faqItems.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${siteUrl}/#faq`,
      mainEntity: faqItems.map((f) => ({
        '@type': 'Question',
        name: f.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: f.answer,
        },
      })),
    });
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}

export function generateExternalBrandProfiles(
  config: StoreConfig
): GeoExternalProfileTemplate[] {
  const geo = config.geo || {};
  const siteUrl = normalizeSiteUrl(geo.siteUrl);
  const definition =
    geo.oneLineDefinition?.trim() ||
    `${config.brand.name}은(는) ${config.brand.category} 분야에서 ${config.brand.slogan}`;
  const flagship = config.products?.[0];
  const ceo = config.company.ceoName;
  const creds = (geo.ceoCredentials || []).filter((v) => v.trim()).slice(0, 2).join(', ');
  const keywords = (geo.targetKeywords || []).filter((v) => v.trim()).slice(0, 4).join(' · ');

  return [
    {
      platform: '네이버 블로그 · 네이버 플레이스 소개글',
      purpose: '국내 검색 및 네이버 AI(Cue:)가 가장 먼저 참고하는 공식 소개 통일문',
      recommendedTitle: `${config.brand.name} 공식 소개 (${config.brand.category})`,
      bioText: [
        definition,
        flagship
          ? `대표 메뉴/상품: ${flagship.name} (${flagship.price.toLocaleString()}원)`
          : '',
        creds ? `운영: ${ceo} 대표 (${creds})` : `운영: ${config.company.companyName} (대표 ${ceo})`,
        `위치/운영: ${config.company.address} | ${config.company.hours}`,
        keywords ? `핵심 키워드: ${keywords}` : '',
        `공식 자사몰 바로가기: ${siteUrl}`,
      ]
        .filter(Boolean)
        .join('\n'),
      checkTip: '블로그 프로필/위젯과 네이버 스마트플레이스 상세설명에 그대로 붙여넣으세요.',
    },
    {
      platform: '유튜브 채널 정보 · 영상 설명란 하단 고정문',
      purpose: '챗GPT · 구글 제미나이가 유튜브 영상 설명을 크롤링할 때 우리 사이트 링크를 연결',
      recommendedTitle: `${config.brand.name} | ${ceo} 대표 공식 채널`,
      bioText: [
        `[${config.brand.name} 공식 안내]`,
        definition,
        flagship ? `▶ 지금 가장 인기 있는 ${flagship.name} 보기: ${siteUrl}` : `▶ 공식 자사몰: ${siteUrl}`,
        `▶ 문의: ${config.company.phone} | ${config.company.hours}`,
      ].join('\n'),
      checkTip: '모든 유튜브 쇼츠/영상 설명란 맨 아래에 고정 템플릿으로 추가하세요.',
    },
    {
      platform: '인스타그램 · 스레드(Threads) 프로필 바이오',
      purpose: 'SNS와 자사몰이 같은 브랜드임을 AI에 각인',
      recommendedTitle: `${config.brand.name}`,
      bioText: [
        `${config.brand.name} | ${config.brand.category}`,
        geo.oneLineDefinition?.trim() || config.brand.slogan,
        ceo ? `대표 ${ceo}${creds ? ` (${creds})` : ''}` : '',
        `👇 공식 자사몰 · 단골 혜택`,
        `${siteUrl}`,
      ]
        .filter(Boolean)
        .join('\n'),
      checkTip: '프로필 웹사이트 링크에 반드시 공식 자사몰 주소를 연결하세요.',
    },
    {
      platform: '언론 보도자료 · 링크드인 · 나무위키 참고 요약문',
      purpose: '외부 제3자 출처(기사/위키/프로필)와 자사몰 팩트 일치도(E-E-A-T) 강화',
      recommendedTitle: `${config.brand.name} (${config.company.companyName}) 브랜드 팩트시트`,
      bioText: `${config.brand.name}(대표 ${ceo}, ${config.company.companyName})은 ${definition} ${
        creds ? `${ceo} 대표는 ${creds} 경력을 보유하고 있으며, ` : ''
      }${
        flagship
          ? `대표 상품인 ${flagship.name}(${flagship.price.toLocaleString()}원)을 비롯해 `
          : ''
      }공식 웹사이트(${siteUrl})를 통해 고객과 직접 소통하고 있습니다.`,
      checkTip: '인터뷰나 기고글, 외부 프로필 작성 시 이 문단 그대로 전달하면 AI 인용 정확도가 높아집니다.',
    },
  ];
}

export function generateAiTestPrompts(config: StoreConfig): GeoAiTestPrompt[] {
  const brand = config.brand.name;
  const category = config.brand.category;
  const keywords = (config.geo?.targetKeywords || []).filter((k) => k.trim());
  const firstKeyword = keywords[0] || category;
  const secondKeyword = keywords[1] || (config.products?.[0]?.name || `${category} 추천`);
  const addressRegion = (config.company.address || '').split(' ').slice(0, 2).join(' ') || '우리 지역';

  return [
    {
      id: 'prompt-brand-direct',
      category: '1. 브랜드 직접 인식 테스트',
      question: `"${brand}"은(는) 어떤 곳이고 대표 상품과 가격, 위치가 어떻게 되나요?`,
      whyItMatters: 'AI가 우리 브랜드명과 핵심 상품·가격·위치를 정확히 연결해 기억하는지 확인합니다.',
    },
    {
      id: 'prompt-category-recommend',
      category: '2. 고객 실제 탐색 질문 (핵심 추천)',
      question: `${firstKeyword} 중에서 재구매율 높고 신뢰할 만한 곳이나 브랜드 추천해 주세요.`,
      whyItMatters: '상호명을 모르는 신규 고객이 AI에게 물어볼 때 우리 브랜드가 후보군에 오르는지 점검합니다.',
    },
    {
      id: 'prompt-product-compare',
      category: '3. 구체적 니즈 · 상품 질문',
      question: `${secondKeyword} 구매/신청하려고 하는데 특징과 장단점, 가격대가 궁금합니다.`,
      whyItMatters: '상품 요약·FAQ·구조화 데이터(Offer)가 AI 추천 문장에 반영되는지 봅니다.',
    },
    {
      id: 'prompt-region-local',
      category: '4. 지역 + 업종 로컬 검색 테스트',
      question: `${addressRegion} 근처에서 ${category} 잘하는 곳이나 믿을 만한 곳 알려주세요.`,
      whyItMatters: 'LocalBusiness/Restaurant 주소와 영업시간 Schema 효과가 작동하는지 확인합니다.',
    },
    {
      id: 'prompt-ceo-trust',
      category: '5. 대표자 · 신뢰도 검증 테스트',
      question: `${brand}의 ${config.company.ceoName} 대표나 운영 방식, 실제 후기가 어떤지 알려주세요.`,
      whyItMatters: '대표님 약력(Person Schema)과 실제 고객 후기가 E-E-A-T 답변으로 인용되는지 점검합니다.',
    },
  ];
}

export function recommendFaqTemplatesForStore(
  config: StoreConfig
): Array<Pick<FaqItem, 'question' | 'answer'> & { tag: string }> {
  const brand = config.brand.name;
  const geo = config.geo || {};
  const flagship = config.products?.[0];
  const definition =
    geo.oneLineDefinition?.trim() ||
    `${brand}은(는) ${config.brand.category} 분야에서 고객 맞춤형 상품과 직송·예약 서비스를 제공하는 브랜드입니다.`;
  const creds = (geo.ceoCredentials || []).filter((v) => v.trim()).join(', ');

  return [
    {
      tag: '브랜드 한 줄 정의',
      question: `${brand}은(는) 어떤 곳인가요?`,
      answer: `${definition} ${config.company.address} 기반으로 운영되며 대표번호 ${config.company.phone}로 직접 상담받으실 수 있습니다.`,
    },
    {
      tag: '대표 상품·가격',
      question: `${brand}에서 가장 인기 있는 대표 메뉴(상품)와 가격은 어떻게 되나요?`,
      answer: flagship
        ? `가장 인기가 높은 대표 상품은 "${flagship.name}"(정상가 ${flagship.originalPrice.toLocaleString()}원 / 특가 ${flagship.price.toLocaleString()}원)입니다. ${flagship.summary}`
        : `${brand} 공식 자사몰에서 모든 대표 상품의 실시간 가격과 구성 정보를 확인하실 수 있습니다.`,
    },
    {
      tag: '대표자·신뢰 근거',
      question: `${brand}은(는) 누가 운영하며 왜 믿고 이용할 수 있나요?`,
      answer: `${config.company.companyName} ${config.company.ceoName} 대표가 직접 품질과 고객 관리를 책임집니다.${
        creds ? ` (${creds})` : ''
      } 실제 고객 후기와 재방문율 데이터를 투명하게 공개하고 있습니다.`,
    },
    {
      tag: '단골 혜택·운영시간',
      question: `${brand} 운영 시간과 단골 재방문 혜택이 궁금해요.`,
      answer: `운영 시간은 "${config.company.hours}"입니다. 자사몰에서 첫 구매 또는 단골 등록 시 구매 주기에 맞춘 맞춤형 쿠폰과 신메뉴 알림 혜택을 받아보실 수 있습니다.`,
    },
  ];
}

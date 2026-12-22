import { CrmLogRecord, CustomerProfile, GdrCrmCopyVault } from '@/types/store';

export type CrmPackVersion = 'v1' | 'v2';
export type CrmTabKey = 'all' | 'non_buyer' | 'buyer' | 'vip' | 'churn';

export type CrmCustomer = CustomerProfile & {
  tags?: string[];
  points?: number;
  stamps?: number;
  avg_cycle_days?: number | null;
  last_contacted_at?: string | null;
  coupons?: string[];
};

export type CrmLogItem = CrmLogRecord & {
  channel?: 'sms' | 'kakao' | 'email' | 'automation';
  coupon_code?: string;
  scheduled_at?: string | null;
  converted_count?: number;
  attributed_revenue?: number;
};

export type RfmTier = 'champion' | 'vip' | 'potential' | 'churn' | 'non_buyer';

export interface CustomerLifecycleAnalysis {
  rfmTier: RfmTier;
  rfmLabel: string;
  rfmScore: number;
  aov: number;
  estimatedAnnualLtv: number;
  cycleDays: number | null;
  daysSinceLastOrder: number | null;
  daysUntilNextOrder: number | null;
  isReplenishDue: boolean;
  nextExpectedLabel: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function analyzeCustomerLifecycle(
  customer: CrmCustomer,
  nowMs: number
): CustomerLifecycleAnalysis {
  const count = customer.purchase_count || 0;
  const spent = Number(customer.total_spent || 0);
  const aov = count > 0 ? Math.round(spent / count) : 0;

  let daysSinceLastOrder: number | null = null;
  if (customer.last_order_at) {
    const lastMs = new Date(customer.last_order_at).getTime();
    if (!Number.isNaN(lastMs)) {
      daysSinceLastOrder = Math.max(0, Math.floor((nowMs - lastMs) / DAY_MS));
    }
  }

  // 개인별 구매 주기 산출: 명시값 우선, 없으면 가입일~최근구매일 간격으로 추정
  let cycleDays: number | null =
    typeof customer.avg_cycle_days === 'number' && customer.avg_cycle_days > 0
      ? customer.avg_cycle_days
      : null;

  if (cycleDays === null && count >= 2 && customer.last_order_at && customer.created_at) {
    const startMs = new Date(customer.created_at).getTime();
    const endMs = new Date(customer.last_order_at).getTime();
    if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs > startMs) {
      const spanDays = Math.max(7, Math.round((endMs - startMs) / DAY_MS));
      cycleDays = Math.min(60, Math.max(10, Math.round(spanDays / Math.max(1, count - 1))));
    }
  }
  if (cycleDays === null && count === 1) {
    cycleDays = 25;
  }

  let daysUntilNextOrder: number | null = null;
  if (cycleDays !== null && daysSinceLastOrder !== null) {
    daysUntilNextOrder = cycleDays - daysSinceLastOrder;
  }

  const isChurn =
    count > 0 && daysSinceLastOrder !== null && daysSinceLastOrder >= 60;

  const isReplenishDue =
    count > 0 &&
    !isChurn &&
    cycleDays !== null &&
    daysSinceLastOrder !== null &&
    daysSinceLastOrder >= cycleDays - 5;

  let rfmTier: RfmTier = 'non_buyer';
  let rfmLabel = '신규 미구매';
  if (count === 0) {
    rfmTier = 'non_buyer';
    rfmLabel = '신규 미구매';
  } else if (isChurn) {
    rfmTier = 'churn';
    rfmLabel = '이탈 위기';
  } else if (count >= 5 || spent >= 130000) {
    rfmTier = 'champion';
    rfmLabel = '찐단골 챔피언';
  } else if (count >= 3 || spent >= 100000) {
    rfmTier = 'vip';
    rfmLabel = 'VIP 단골';
  } else {
    rfmTier = 'potential';
    rfmLabel = '잠재 단골';
  }

  // RFM 100점 환산 충성도 지수
  const recencyScore =
    daysSinceLastOrder === null
      ? 10
      : daysSinceLastOrder <= 14
      ? 40
      : daysSinceLastOrder <= 30
      ? 30
      : daysSinceLastOrder < 60
      ? 20
      : 5;
  const freqScore = Math.min(35, count * 6);
  const monScore = Math.min(25, Math.round(spent / 8000));
  const rfmScore = Math.min(100, recencyScore + freqScore + monScore);

  const estimatedAnnualLtv =
    count > 0 && cycleDays
      ? Math.round((365 / cycleDays) * Math.max(aov, 18000))
      : 0;

  let nextExpectedLabel = '데이터 수집 중';
  if (count === 0) {
    nextExpectedLabel = '첫 구매 유도 대상';
  } else if (isChurn) {
    nextExpectedLabel = `${daysSinceLastOrder}일 미방문 (휴면)`;
  } else if (daysUntilNextOrder !== null) {
    if (daysUntilNextOrder > 0 && daysUntilNextOrder <= 5) {
      nextExpectedLabel = `재구매 임박 D-${daysUntilNextOrder}`;
    } else if (daysUntilNextOrder === 0) {
      nextExpectedLabel = '오늘 재구매 예상일';
    } else if (daysUntilNextOrder < 0) {
      nextExpectedLabel = `주기 ${Math.abs(daysUntilNextOrder)}일 경과`;
    } else {
      nextExpectedLabel = `약 ${daysUntilNextOrder}일 후 재구매 예상`;
    }
  }

  return {
    rfmTier,
    rfmLabel,
    rfmScore,
    aov,
    estimatedAnnualLtv,
    cycleDays,
    daysSinceLastOrder,
    daysUntilNextOrder,
    isReplenishDue,
    nextExpectedLabel,
  };
}

const MEMO_TAG_RULES: [RegExp, string][] = [
  [/원두|핸드드립/, '#고소한원두'],
  [/콜드브루/, '#콜드브루'],
  [/선물/, '#선물세트'],
  [/디카페인/, '#디카페인'],
  [/대량|탕비실|사무실/, '#대량구매'],
  [/드립백/, '#드립백'],
  [/웰컴/, '#웰컴타깃'],
  [/이탈/, '#이탈주의'],
];

export function getEffectiveTags(customer: CrmCustomer): string[] {
  if (Array.isArray(customer.tags) && customer.tags.length > 0) {
    return customer.tags;
  }
  const memo = customer.memo || '';
  const derived: string[] = [];
  for (const [pattern, tag] of MEMO_TAG_RULES) {
    if (pattern.test(memo) && !derived.includes(tag)) {
      derived.push(tag);
    }
  }
  if ((customer.purchase_count || 0) === 0 && !derived.includes('#신규회원')) {
    derived.push('#신규회원');
  }
  return derived;
}

export function collectAllTags(customers: CrmCustomer[]): string[] {
  const counts = new Map<string, number>();
  for (const c of customers) {
    for (const tag of getEffectiveTags(c)) {
      counts.set(tag, (counts.get(tag) || 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([tag]) => tag);
}

export function isBirthdayMonth(
  birthDate?: string | null,
  referenceMs?: number
): boolean {
  if (!birthDate) return false;
  const parts = birthDate.split('-');
  if (parts.length < 2) return false;
  const month = parseInt(parts[1], 10);
  if (Number.isNaN(month) || month < 1 || month > 12) return false;
  const refDate = referenceMs ? new Date(referenceMs) : new Date();
  return month === refDate.getMonth() + 1;
}

export function isRecentlyContacted(
  customer: CrmCustomer,
  days = 7,
  nowMs?: number
): boolean {
  if (!customer.last_contacted_at) return false;
  const contactMs = new Date(customer.last_contacted_at).getTime();
  if (Number.isNaN(contactMs)) return false;
  const ref = nowMs ?? Date.now();
  return ref - contactMs <= days * DAY_MS;
}

export function isStampNearGoal(customer: CrmCustomer, threshold = 8): boolean {
  return (customer.stamps || 0) >= threshold;
}

export interface SecretCouponPreset {
  code: string;
  label: string;
  benefitText: string;
  discount?: number;
}

export const CUSTOM_COUPONS_STORAGE_KEY = 'gadoory_custom_coupons_v2';

export const SECRET_COUPON_PRESETS: SecretCouponPreset[] = [
  { code: 'SECRET3000', label: '3,000원 즉시할인', benefitText: '3,000원 시크릿 할인', discount: 3000 },
  { code: 'FREESHIP', label: '무료배송 쿠폰', benefitText: '전 상품 무료배송 혜택', discount: 3000 },
  { code: 'VIP20', label: 'VIP 20% 특가', benefitText: 'VIP 단독 20% 특별 할인', discount: 5000 },
  { code: 'BIRTHDAY5000', label: '생일축하 5,000원', benefitText: '생일 축하 5,000원 선물 쿠폰', discount: 5000 },
  { code: 'WELCOME3000', label: '첫구매 웰컴 3,000원', benefitText: '첫 주문 웰컴 3,000원 할인', discount: 3000 },
  { code: 'CART5PCT', label: '장바구니 5% 추가할인', benefitText: '장바구니 이탈 복구 5% 특별할인', discount: 2000 },
  { code: 'REVIEW2000P', label: '포토후기 2,000P 적립', benefitText: '포토후기 작성 즉시 2,000P 지급', discount: 2000 },
  { code: 'POINTBONUS', label: '소멸예정 포인트 더블혜택', benefitText: '보유 적립금 사용 시 추가 보너스 혜택', discount: 2000 },
  { code: 'WEEKEND15', label: '금요·주말 15% 타임특가', benefitText: '금요일 퇴근길·주말 한정 15% 특가', discount: 3000 },
  { code: 'WINBACK5000', label: '컴백 5,000원 특별할인', benefitText: '60일 휴면 복귀 5,000원 특별 할인', discount: 5000 },
];

export function loadMergedCouponPresets(): SecretCouponPreset[] {
  if (typeof window === 'undefined') return SECRET_COUPON_PRESETS;
  try {
    const raw = localStorage.getItem(CUSTOM_COUPONS_STORAGE_KEY);
    if (!raw) return SECRET_COUPON_PRESETS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return SECRET_COUPON_PRESETS;
    const customList = parsed.filter(
      (item): item is SecretCouponPreset =>
        Boolean(item && typeof item.code === 'string' && typeof item.label === 'string')
    );
    const customCodes = new Set(customList.map((c) => c.code));
    return [
      ...SECRET_COUPON_PRESETS.filter((p) => !customCodes.has(p.code)),
      ...customList,
    ];
  } catch {
    return SECRET_COUPON_PRESETS;
  }
}

export type AiCopySituation =
  | 'all_notice'
  | 'replenish'
  | 'first_repeat'
  | 'winback_30d'
  | 'rain_weather'
  | 'weekend_deal'
  | 'high_spender'
  | 'vip_early'
  | 'birthday'
  | 'winback'
  | 'welcome';

export type AiCopyTone = 'friendly' | 'premium' | 'urgent';

export interface AiCopyVariant {
  id: string;
  title: string;
  subject?: string;
  body: string;
}

export function upsertCouponSnippetInText(
  text: string,
  couponCode: string,
  benefitText?: string
): string {
  const cleaned = text
    .replace(
      /\n?🎟️\s*(?:단골 시크릿 쿠폰|시크릿 쿠폰코드|쿠폰코드)\s*:[^\n]*/g,
      ''
    )
    .replace(/\s*\((?:쿠폰코드|할인코드)\s*:\s*[A-Z0-9_-]+\)/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (!couponCode) {
    return cleaned;
  }

  const presetBenefit =
    benefitText ||
    loadMergedCouponPresets().find((p) => p.code === couponCode)?.benefitText;
  const couponLine = presetBenefit
    ? `🎟️ 단골 시크릿 쿠폰: [${couponCode}] (${presetBenefit})`
    : `🎟️ 단골 시크릿 쿠폰: [${couponCode}]`;

  return cleaned ? `${cleaned}\n${couponLine}` : couponLine;
}

const LOCKED_AUTOMATION_SAMPLE =
  '[가두리 CRM 팩 인증 시 자동 발송 추천 문구가 서버에서 활성화됩니다]';

// [GDR_VAULT_START]
const BUILTIN_CRM_COPY_VAULT: GdrCrmCopyVault | null = null;
// [GDR_VAULT_END]

let runtimeCrmCopyVault: GdrCrmCopyVault | null = BUILTIN_CRM_COPY_VAULT;

export function getBuiltinCrmCopyVault(): GdrCrmCopyVault | null {
  return BUILTIN_CRM_COPY_VAULT;
}

export function hydrateCrmCopyVault(vault?: GdrCrmCopyVault | null): void {
  if (vault && vault.unlocked && vault.situationTemplates) {
    runtimeCrmCopyVault = vault;
    return;
  }
  runtimeCrmCopyVault = BUILTIN_CRM_COPY_VAULT;
}

function interpolateVaultText(tpl: string, vars: Record<string, string>): string {
  return tpl.replace(
    /\{\{(urgencyLead|customerCall|brandName|codeLine|signOff)\}\}/g,
    (_, key) => vars[key] ?? ''
  );
}

export function generateAiMarketingCopy(params: {
  brandName: string;
  situation: AiCopySituation;
  tone: AiCopyTone;
  couponCode?: string;
}): AiCopyVariant[] {
  const { brandName, situation, tone, couponCode } = params;
  const couponPreset = couponCode
    ? loadMergedCouponPresets().find((p) => p.code === couponCode)
    : undefined;
  const codeLine = couponCode
    ? `\n🎟️ 단골 시크릿 쿠폰: [${couponCode}]${
        couponPreset ? ` (${couponPreset.benefitText})` : ''
      }`
    : '';

  const customerCall =
    tone === 'friendly'
      ? '#{name} 단골님'
      : tone === 'premium'
      ? '존경하는 #{name} 고객님'
      : '#{name}님';

  const signOff =
    tone === 'friendly'
      ? '오늘도 기분 좋은 하루 보내세요 😊'
      : tone === 'premium'
      ? `변함없는 성원에 깊이 감사드립니다.\n${brandName} 드림`
      : '혜택 마감 전 지금 바로 스토어에서 확인해 보세요!';

  const urgencyLead =
    tone === 'urgent'
      ? '[오늘 마감 임박] '
      : tone === 'premium'
      ? `[${brandName} VIP 케어] `
      : `[${brandName}] `;

  const activeVault = runtimeCrmCopyVault;
  const templates = activeVault?.unlocked
    ? activeVault.situationTemplates?.[situation]
    : undefined;

  if (!templates || templates.length === 0) {
    return [
      {
        id: 'locked-1',
        title: '🔒 CRM 팩 인증 필요',
        subject: `[${brandName}] 가두리 CRM 팩 인증이 필요합니다`,
        body: `[${brandName}] 수퍼관리자 승인 이용 기간 내에만 프리미엄 추천 문구 99종이 서버에서 활성화됩니다. 스토어 인증키(gdr_live_...) 상태를 확인해 주세요.`,
      },
    ];
  }

  const vars = { urgencyLead, customerCall, brandName, codeLine, signOff };
  return templates.map((item) => ({
    id: item.id,
    title: item.title,
    subject: interpolateVaultText(item.subjectTemplate, vars),
    body: interpolateVaultText(item.bodyTemplate, vars),
  }));
}

export function formatAdvertisingCompliance(
  rawText: string,
  brandName: string,
  includeCompliance: boolean
): string {
  const trimmed = rawText.trim();
  if (!includeCompliance || !trimmed) return rawText;

  let result = trimmed;
  if (!result.startsWith('(광고)')) {
    result = `(광고) ${result}`;
  }
  if (!result.includes('무료수신거부') && !result.includes('수신거부')) {
    result = `${result}\n\n[무료수신거부] 080-000-0000 (${brandName})`;
  }
  return result;
}

export function isNightTimeHours(date = new Date()): boolean {
  const hour = date.getHours();
  return hour >= 21 || hour < 8;
}

export const AUTOMATION_RECIPES_STORAGE_KEY = 'gadoory_crm_auto_recipes_v3';

export type AutomationRecipeCategory =
  | 'conversion'
  | 'retention'
  | 'vip_reward'
  | 'time_special';

export type AutomationRecipeId =
  | 'welcome_3d'
  | 'replenish_due'
  | 'birthday_month'
  | 'winback_60d'
  | 'review_request_3d'
  | 'point_expiry_fomo';

export interface AutomationRecipeDef {
  id: AutomationRecipeId;
  category: AutomationRecipeCategory;
  categoryLabel: string;
  expectedEffectBadge: string;
  defaultSchedule: string;
  defaultEnabled: boolean;
  title: string;
  triggerDesc: string;
  recommendedChannel: 'kakao' | 'sms' | 'email';
  couponCode: string;
  sampleMessage: string;
}

export const AUTOMATION_RECIPES: AutomationRecipeDef[] = [
  {
    id: 'welcome_3d',
    category: 'conversion',
    categoryLabel: '신규 가입 케어',
    expectedEffectBadge: '첫구매 전환 +34%',
    defaultSchedule: '가입 72시간 후 · 매일 오전 10:30 자동 발송',
    defaultEnabled: false,
    title: '🌱 첫 가입 환영 안내',
    triggerDesc: '가입 후 아직 구매가 없는 신규 회원 (0회 구매)',
    recommendedChannel: 'kakao',
    couponCode: 'WELCOME3000',
    sampleMessage:
      BUILTIN_CRM_COPY_VAULT?.automationSamples?.welcome_3d || LOCKED_AUTOMATION_SAMPLE,
  },
  {
    id: 'replenish_due',
    category: 'retention',
    categoryLabel: '재구매 알림',
    expectedEffectBadge: '재주문 적중률 +51%',
    defaultSchedule: '평균 소비주기 D-5 · 매일 오전 10:00 자동 발송',
    defaultEnabled: false,
    title: '⏰ 재구매 시기 알림',
    triggerDesc: '지난 구매 이후 평균 소비 주기가 도래한 단골 고객',
    recommendedChannel: 'kakao',
    couponCode: 'SECRET3000',
    sampleMessage:
      BUILTIN_CRM_COPY_VAULT?.automationSamples?.replenish_due || LOCKED_AUTOMATION_SAMPLE,
  },
  {
    id: 'birthday_month',
    category: 'vip_reward',
    categoryLabel: '기념일 케어',
    expectedEffectBadge: '감동 재방문 +39%',
    defaultSchedule: '생일 당월 1일 · 매일 오전 09:30 자동 발송',
    defaultEnabled: false,
    title: '🎂 이달의 생일 축하',
    triggerDesc: '이번 달 생일을 맞이하신 마케팅 수신 동의 단골',
    recommendedChannel: 'kakao',
    couponCode: 'BIRTHDAY5000',
    sampleMessage:
      BUILTIN_CRM_COPY_VAULT?.automationSamples?.birthday_month || LOCKED_AUTOMATION_SAMPLE,
  },
  {
    id: 'winback_60d',
    category: 'retention',
    categoryLabel: '휴면 복귀',
    expectedEffectBadge: '휴면 복귀 +22%',
    defaultSchedule: '60일 미방문 도달 시 · 매일 오후 06:00 자동 발송',
    defaultEnabled: false,
    title: '💌 60일 미방문 안부',
    triggerDesc: '마지막 구매 후 60일 이상 방문이 뜸해진 단골 고객',
    recommendedChannel: 'sms',
    couponCode: 'WINBACK5000',
    sampleMessage:
      BUILTIN_CRM_COPY_VAULT?.automationSamples?.winback_60d || LOCKED_AUTOMATION_SAMPLE,
  },
  {
    id: 'review_request_3d',
    category: 'conversion',
    categoryLabel: '리뷰 수집',
    expectedEffectBadge: '후기 작성률 3.5배',
    defaultSchedule: '배송 완료 +3일차 · 매일 오전 11:00 자동 발송',
    defaultEnabled: false,
    title: '⭐ 구매 후 리뷰 요청',
    triggerDesc: '최근 3주(21일) 내 구매 완료한 단골에게 포토후기 유도',
    recommendedChannel: 'kakao',
    couponCode: 'REVIEW2000P',
    sampleMessage:
      BUILTIN_CRM_COPY_VAULT?.automationSamples?.review_request_3d || LOCKED_AUTOMATION_SAMPLE,
  },
  {
    id: 'point_expiry_fomo',
    category: 'vip_reward',
    categoryLabel: '적립 리마인드',
    expectedEffectBadge: '포인트 전환 +47%',
    defaultSchedule: '포인트/스탬프 소멸 D-3 · 매주 수요일 오전 11:00',
    defaultEnabled: false,
    title: '☕ 스탬프·포인트 리마인드',
    triggerDesc: '적립금 2,000P 이상 또는 스탬프 7개 이상 보유한 단골',
    recommendedChannel: 'sms',
    couponCode: 'POINTBONUS',
    sampleMessage:
      BUILTIN_CRM_COPY_VAULT?.automationSamples?.point_expiry_fomo || LOCKED_AUTOMATION_SAMPLE,
  },
];

export const DEFAULT_ENABLED_RECIPES: Record<AutomationRecipeId, boolean> =
  AUTOMATION_RECIPES.reduce((acc, r) => {
    acc[r.id] = r.defaultEnabled;
    return acc;
  }, {} as Record<AutomationRecipeId, boolean>);

export function mergeEnabledRecipes(
  storedRaw?: string | null
): Record<AutomationRecipeId, boolean> {
  const merged = { ...DEFAULT_ENABLED_RECIPES };
  if (!storedRaw) return merged;
  try {
    const parsed = JSON.parse(storedRaw) as Record<string, unknown>;
    for (const r of AUTOMATION_RECIPES) {
      if (typeof parsed[r.id] === 'boolean') {
        merged[r.id] = parsed[r.id] as boolean;
      }
    }
  } catch {
    // ignore malformed localStorage JSON
  }
  return merged;
}

export function countActiveAutomationRecipes(storedRaw?: string | null): number {
  return Object.values(mergeEnabledRecipes(storedRaw)).filter(Boolean).length;
}

export function matchAutomationRecipeCustomers(
  recipeId: AutomationRecipeDef['id'],
  customers: CrmCustomer[],
  nowMs: number
): CrmCustomer[] {
  return customers.filter((c) => {
    if (!c.marketing_consent) return false;
    const analysis = analyzeCustomerLifecycle(c, nowMs);
    if (recipeId === 'welcome_3d') {
      return (c.purchase_count || 0) === 0;
    }
    if (recipeId === 'review_request_3d') {
      return (
        (c.purchase_count || 0) >= 1 &&
        analysis.daysSinceLastOrder !== null &&
        analysis.daysSinceLastOrder <= 21
      );
    }
    if (recipeId === 'replenish_due') {
      return analysis.isReplenishDue;
    }
    if (recipeId === 'winback_60d') {
      return analysis.rfmTier === 'churn';
    }
    if (recipeId === 'point_expiry_fomo') {
      return (c.points || 0) >= 2000 || (c.stamps || 0) >= 7;
    }
    if (recipeId === 'birthday_month') {
      return isBirthdayMonth(c.birth_date, nowMs);
    }
    return false;
  });
}

export type AutomationChannel = 'kakao' | 'sms' | 'email';

export interface RecipeCustomConfig {
  channel: AutomationChannel;
  scheduleLabel: string;
  sendTime?: string;
  triggerTiming?: string;
  message: string;
  subject?: string;
  couponCode?: string;
}

export const CHANNEL_OPTIONS: {
  id: AutomationChannel;
  label: string;
  shortLabel: string;
  activeClass: string;
}[] = [
  {
    id: 'kakao',
    label: '카카오톡',
    shortLabel: '카톡',
    activeClass: 'bg-[#FEE500] text-[#3C1E1E] border-amber-300 shadow-2xs',
  },
  {
    id: 'sms',
    label: '문자(SMS)',
    shortLabel: '문자',
    activeClass: 'bg-slate-900 text-white border-slate-900 shadow-2xs',
  },
  {
    id: 'email',
    label: '이메일',
    shortLabel: '이메일',
    activeClass: 'bg-blue-600 text-white border-blue-600 shadow-2xs',
  },
];

export const CATEGORY_STYLE_MAP: Record<
  AutomationRecipeCategory,
  { badgeClass: string; effectClass: string }
> = {
  conversion: {
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    effectClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  retention: {
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    effectClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  vip_reward: {
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    effectClass: 'bg-purple-50 text-purple-700 border-purple-200',
  },
  time_special: {
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    effectClass: 'bg-orange-50 text-orange-700 border-orange-200',
  },
};

export const TIME_PRESETS: { value: string; label: string }[] = [
  { value: '09:00', label: '오전 09:00 (출근길)' },
  { value: '10:00', label: '오전 10:00 (오전 골든타임)' },
  { value: '10:30', label: '오전 10:30 (오전 여유시간)' },
  { value: '11:30', label: '오전 11:30 (점심 직전)' },
  { value: '12:30', label: '오후 12:30 (점심 식후)' },
  { value: '14:00', label: '오후 02:00 (오후 티타임)' },
  { value: '16:00', label: '오후 04:00 (오후 마감/준비)' },
  { value: '18:00', label: '오후 06:00 (퇴근길 골든타임)' },
  { value: '19:30', label: '오후 07:30 (저녁 식후 쇼핑)' },
  { value: '20:00', label: '오후 08:00 (야간 제한 전 마감)' },
];

export const TRIGGER_TIMING_PRESETS: string[] = [
  '가입 24시간 후',
  '가입 72시간 후',
  '이탈 감지 2시간 후',
  '이탈 감지 24시간 후',
  '배송 완료 +1일차',
  '배송 완료 +3일차',
  '배송 완료 +7일차',
  '첫 구매 +7일차',
  '첫 구매 +14일차',
  '첫 구매 +30일차',
  '평균 소비주기 D-7',
  '평균 소비주기 D-5',
  '평균 소비주기 D-3',
  '30일 미방문 도달 시',
  '60일 미방문 도달 시',
  '90일 미방문 도달 시',
  '등급 달성 즉시',
  '포인트/스탬프 소멸 D-7',
  '포인트/스탬프 소멸 D-3',
  '포인트/스탬프 소멸 D-1',
  '생일 당월 1일',
  '생일 당일',
  '매주 금요일',
  '매주 토요일',
  '매월 1일',
];

export function format24hToKoreanTime(hhmm: string): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec((hhmm || '').trim());
  if (!match) return '오전 10:00';
  const h24 = Math.min(23, Math.max(0, Number(match[1])));
  const min = match[2];
  const period = h24 < 12 ? '오전' : '오후';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${period} ${String(h12).padStart(2, '0')}:${min}`;
}

export function parseScheduleParts(scheduleLabel: string): {
  triggerTiming: string;
  sendTime: string;
} {
  let sendTime = '10:00';
  const koMatch = /(오전|오후)\s*(\d{1,2}):(\d{2})/.exec(scheduleLabel);
  if (koMatch) {
    let h = Number(koMatch[2]);
    const min = koMatch[3];
    if (koMatch[1] === '오후' && h < 12) h += 12;
    if (koMatch[1] === '오전' && h === 12) h = 0;
    sendTime = `${String(h).padStart(2, '0')}:${min}`;
  } else {
    const h24Match = /(\d{2}):(\d{2})/.exec(scheduleLabel);
    if (h24Match) {
      sendTime = `${h24Match[1]}:${h24Match[2]}`;
    }
  }

  const head = scheduleLabel.split('·')[0].trim();
  const triggerTiming =
    head.replace(/(오전|오후)\s*\d{1,2}:\d{2}.*$/, '').trim() || '매일 조건 도달 시';
  return { triggerTiming, sendTime };
}

export function buildScheduleLabel(triggerTiming: string, sendTime: string): string {
  const cleanTiming = triggerTiming.trim() || '매일 조건 도달 시';
  const koTime = format24hToKoreanTime(sendTime);
  if (cleanTiming.startsWith('매주') || cleanTiming.startsWith('매월')) {
    return `${cleanTiming} ${koTime} 자동 발송`;
  }
  return `${cleanTiming} · 매일 ${koTime} 자동 발송`;
}

export function isRestrictedNightTime(hhmm: string): boolean {
  const match = /^(\d{1,2}):(\d{2})$/.exec((hhmm || '').trim());
  if (!match) return false;
  const hour = Number(match[1]);
  return hour >= 21 || hour < 8;
}

export function getRecipeBaseSampleMessage(recipe: AutomationRecipeDef): string {
  if (runtimeCrmCopyVault?.unlocked) {
    return runtimeCrmCopyVault.automationSamples?.[recipe.id] || recipe.sampleMessage;
  }
  return LOCKED_AUTOMATION_SAMPLE;
}

export function getRecipeMessageTemplates(
  recipe: AutomationRecipeDef,
  brandName = '내 가게'
): {
  id: string;
  label: string;
  subject: string;
  body: string;
}[] {
  const cleanTitle = recipe.title.replace(/^[^\w가-힣]+\s*/, '').trim();
  if (!runtimeCrmCopyVault?.unlocked) {
    return [
      {
        id: 'locked',
        label: '🔒 CRM 팩 인증 필요',
        subject: `[${brandName}] 가두리 CRM 팩 인증 필요`,
        body: LOCKED_AUTOMATION_SAMPLE,
      },
    ];
  }
  const baseSample = getRecipeBaseSampleMessage(recipe);
  return [
    {
      id: 'friendly',
      label: '샘플 1: 다정·친근한 안부',
      subject: `[${brandName}] #{name}님, ${cleanTitle} 혜택을 챙겨드렸어요`,
      body: baseSample,
    },
    {
      id: 'benefit',
      label: '샘플 2: 혜택·쿠폰 강조',
      subject: `[${brandName}] #{name}님 전용 ${cleanTitle} 쿠폰 [${recipe.couponCode}] 도착`,
      body: `[${brandName}] #{name} 단골님! 지금 바로 쓰실 수 있는 [${recipe.couponCode}] 특별 혜택을 발급해 드렸습니다. 다음 주문 시 잊지 말고 알뜰하게 적용해 보세요!`,
    },
    {
      id: 'urgent',
      label: '샘플 3: 간결·핵심 알림',
      subject: `[${brandName}] #{name}님, ${cleanTitle} 안내드립니다`,
      body: `[${brandName}] #{name}님, ${cleanTitle} 시점이 되어 안내드려요. 전용 코드 [${recipe.couponCode}]와 함께 지금 스토어에서 확인해 보세요!`,
    },
  ];
}

export function resolveEffectiveRecipeConfig(
  recipe: AutomationRecipeDef,
  saved?: RecipeCustomConfig,
  brandName = '내 가게'
): RecipeCustomConfig {
  const baseLabel = saved?.scheduleLabel || recipe.defaultSchedule;
  const parsed = parseScheduleParts(baseLabel);
  const channel: AutomationChannel =
    saved?.channel === 'kakao' || saved?.channel === 'sms' || saved?.channel === 'email'
      ? saved.channel
      : recipe.recommendedChannel;
  const cleanTitle = recipe.title.replace(/^[^\w가-힣]+\s*/, '').trim();

  return {
    channel,
    scheduleLabel: baseLabel,
    sendTime: saved?.sendTime || parsed.sendTime,
    triggerTiming: saved?.triggerTiming || parsed.triggerTiming,
    message: saved?.message || getRecipeBaseSampleMessage(recipe),
    subject: saved?.subject || `[${brandName}] #{name}님, ${cleanTitle} 안내`,
    couponCode:
      typeof saved?.couponCode === 'string' ? saved.couponCode : recipe.couponCode,
  };
}

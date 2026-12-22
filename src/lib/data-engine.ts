/* GADOORY Turnkey Store Engine | License Serial: GDR-WM-A11-B571BDC016CB | Unauthorized redistribution prohibited */
import fs from 'fs';
import path from 'path';
import { createClient } from '@supabase/supabase-js';
import {
  StoreConfig,
  CustomerProfile,
  OrderRecord,
  CrmLogRecord,
  OrderStatus,
  PopupItem,
  BoardPostItem,
  BoardCommentItem,
  DailyVisitMetric,
  ProductClickMetric,
  GdrMarketingPostItem,
  GdrMembershipState,
  GdrMonthlyEventItem,
  GdrStoreRecord,
  GdrWalletSummary,
} from '@/types/store';
import defaultStoreConfig from '@/data/store-config.json';
import defaultMockCrm from '@/data/mock-crm-data.json';
import { getEffectiveEnvKeys, getEnvStatusSummary, parseDotEnvFile } from '@/lib/env-status';
import { getBuiltinCrmCopyVault } from '@/components/admin/crm/crm-intelligence';

const STORE_CONFIG_PATH = path.join(process.cwd(), 'src', 'data', 'store-config.json');
const MOCK_CRM_PATH = path.join(process.cwd(), 'src', 'data', 'mock-crm-data.json');
const LOCAL_HUB_JSON_PATH = path.join(process.cwd(), 'src', 'data', 'mock-gdr-hub.json');
const ENV_LOCAL_PATH = path.join(process.cwd(), '.env.local');

const IS_INSTRUCTOR_WORKSPACE =
  fs.existsSync(LOCAL_HUB_JSON_PATH) ||
  fs.existsSync(path.join(process.cwd(), 'src', 'app', 'admin1234')) ||
  fs.existsSync(path.join(process.cwd(), '.next', 'server', 'app', 'admin1234'));

let cachedStoreConfigMtime = -1;
let cachedStoreConfigData: StoreConfig | null = null;

let cachedMockDbMtime = -1;
let cachedMockDbData: MockDbShape | null = null;

let cachedLocalHubMtime = -1;
let cachedLocalHubData: {
  stores?: GdrStoreRecord[];
  monthlyEvents?: GdrMonthlyEventItem[];
  marketingPosts?: GdrMarketingPostItem[];
} | null = null;

function loadLocalHubFallbackFeed(): {
  monthlyEvents: GdrMonthlyEventItem[];
  marketingPosts: GdrMarketingPostItem[];
} {
  try {
    if (fs.existsSync(LOCAL_HUB_JSON_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(LOCAL_HUB_JSON_PATH, 'utf-8')) as {
        monthlyEvents?: GdrMonthlyEventItem[];
        marketingPosts?: GdrMarketingPostItem[];
      };
      return {
        monthlyEvents: (parsed.monthlyEvents || []).filter((e) => e.is_published !== false),
        marketingPosts: parsed.marketingPosts || [],
      };
    }
  } catch {}
  return { monthlyEvents: [], marketingPosts: [] };
}

const initialLocalHubFeed = loadLocalHubFallbackFeed();
const defaultFallbackMonthlyEvents: GdrMonthlyEventItem[] = initialLocalHubFeed.monthlyEvents;
const defaultFallbackMarketingPosts: GdrMarketingPostItem[] = initialLocalHubFeed.marketingPosts;

function evaluateLocalStore(store: GdrStoreRecord): GdrStoreRecord {
  const kstMs = Date.now() + 9 * 60 * 60 * 1000;
  const today = new Date(kstMs).toISOString().slice(0, 10);
  const startDate = store.start_date?.trim() || '';
  const endDate = store.end_date?.trim() || '';

  let daysRemaining: number | null = null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    const endMs = Date.parse(`${endDate}T00:00:00Z`);
    const todayMs = Date.parse(`${today}T00:00:00Z`);
    daysRemaining = Math.round((endMs - todayMs) / (24 * 60 * 60 * 1000));
  }

  let membershipState: GdrMembershipState = 'active';
  if (store.status === 'suspended') {
    membershipState = 'suspended';
  } else if (endDate && today > endDate) {
    membershipState = 'expired';
  } else {
    membershipState = 'active';
  }

  return {
    ...store,
    start_date: startDate,
    end_date: endDate,
    membership_state: membershipState,
    days_remaining: daysRemaining,
  };
}

let cachedSupabaseKeySig = '';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let cachedSupabaseAdminClient: any = null;

const inflightWalletMap = new Map<string, Promise<GdrWalletSummary>>();

function isCloudServerlessRuntime(): boolean {
  return Boolean(process.env.VERCEL) || process.cwd().startsWith('/var/task');
}

export function readGdrEnvConfig(fallbackOrigin?: string): {
  storeKey: string;
  hubUrl: string;
  hasExplicitHubUrl: boolean;
} {
  const fileVars = parseDotEnvFile();
  const storeKey = (fileVars.GDR_STORE_KEY || process.env.GDR_STORE_KEY || '').trim();
  let hubUrl = (fileVars.GDR_HUB_URL || process.env.GDR_HUB_URL || '').trim();

  const hasExplicitHubUrl = Boolean(hubUrl);
  if (!hubUrl) {
    if (fallbackOrigin && (IS_INSTRUCTOR_WORKSPACE || isCloudServerlessRuntime())) {
      hubUrl = fallbackOrigin;
    } else {
      hubUrl = 'https://my-gadoory.vercel.app';
    }
  }
  return {
    storeKey,
    hubUrl: hubUrl.replace(/\/+$/, ''),
    hasExplicitHubUrl,
  };
}

export function saveGdrMembershipKeyToEnvLocal(
  storeKey: string,
  hubUrl?: string,
  options?: { allowOnHub?: boolean }
) {
  // 클라우드(Vercel) 및 본진 플랫폼 허브에서는 다중 사용자 격리를 위해 공용 .env.local을 덮어쓰지 않습니다.
  if (isCloudServerlessRuntime() || (IS_INSTRUCTOR_WORKSPACE && !options?.allowOnHub)) {
    return;
  }
  const existing = parseDotEnvFile() as Record<string, string>;
  const keys = getEffectiveEnvKeys();
  const cleanKey = storeKey.trim();
  const cleanHub = (
    hubUrl?.trim() ||
    existing.GDR_HUB_URL ||
    process.env.GDR_HUB_URL ||
    'https://my-gadoory.vercel.app'
  ).replace(/\/+$/, '');

  const lines: string[] = [
    '# ====================================================================',
    '# [My Gadoory] 내 자사몰 직접 연결 API 키 & 사용자 인증 설정 (.env.local)',
    `# 업데이트 일시: ${new Date().toISOString()}`,
    '# ====================================================================',
    '',
  ];

  const existingSuperPw =
    existing.GDR_SUPER_ADMIN_PASSWORD || process.env.GDR_SUPER_ADMIN_PASSWORD || '';
  if (existingSuperPw) {
    lines.push(`GDR_SUPER_ADMIN_PASSWORD=${existingSuperPw}`, '');
  }

  const existingStoreAdminPw =
    existing.STORE_ADMIN_PASSWORD || process.env.STORE_ADMIN_PASSWORD || '';
  if (existingStoreAdminPw) {
    lines.push(`STORE_ADMIN_PASSWORD=${existingStoreAdminPw}`, '');
  }

  lines.push(
    '# 0. 가두리 사용자 인증 키 (고객관리 CRM · 매월 이벤트 · 마케팅 뉴스 이용권)',
    `GDR_HUB_URL=${cleanHub}`,
    `GDR_STORE_KEY=${cleanKey}`,
    '',
    '# 1. 내 수파베이스 Supabase (내 쇼핑몰 고객 · 주문 DB)',
    `NEXT_PUBLIC_SUPABASE_URL=${keys.NEXT_PUBLIC_SUPABASE_URL}`,
    `NEXT_PUBLIC_SUPABASE_ANON_KEY=${keys.NEXT_PUBLIC_SUPABASE_ANON_KEY}`,
    `SUPABASE_SERVICE_ROLE_KEY=${keys.SUPABASE_SERVICE_ROLE_KEY}`,
    '',
    '# 2. 내 토스페이먼츠 Toss Payments (카드 · 간편결제)',
    `NEXT_PUBLIC_TOSS_CLIENT_KEY=${keys.NEXT_PUBLIC_TOSS_CLIENT_KEY}`,
    `TOSS_SECRET_KEY=${keys.TOSS_SECRET_KEY}`,
    '',
    '# 3. 내 솔라피 Solapi (단골 문자 SMS/LMS 발송)',
    `SOLAPI_API_KEY=${keys.SOLAPI_API_KEY}`,
    `SOLAPI_API_SECRET=${keys.SOLAPI_API_SECRET}`,
    `SOLAPI_SENDER_PHONE=${keys.SOLAPI_SENDER_PHONE}`,
    ''
  );

  if (existing.RESEND_API_KEY || existing.RESEND_FROM_EMAIL) {
    lines.push(
      '# 4. 리센드 Resend (선택 이메일 발송)',
      `RESEND_API_KEY=${existing.RESEND_API_KEY || ''}`,
      `RESEND_FROM_EMAIL=${existing.RESEND_FROM_EMAIL || ''}`,
      ''
    );
  }

  try {
    fs.writeFileSync(ENV_LOCAL_PATH, lines.join('\n'), 'utf-8');
  } catch (e) {
    console.warn('[saveGdrMembershipKeyToEnvLocal] Read-only filesystem skipped:', e);
  }
}

export function hasGdrStoreKey(): boolean {
  return Boolean(readGdrEnvConfig().storeKey);
}

async function buildDefaultUnlockedWallet(
  hubUrl: string,
  isInstructorWorkspace: boolean
): Promise<GdrWalletSummary> {
  const kstMs = Date.now() + 9 * 60 * 60 * 1000;
  const today = new Date(kstMs).toISOString().slice(0, 10);

  let monthlyEvents = defaultFallbackMonthlyEvents;
  let marketingPosts = defaultFallbackMarketingPosts;

  if (monthlyEvents.length === 0 || marketingPosts.length === 0) {
    try {
      const sb = getSupabaseAdmin();
      if (sb) {
        const [evtRes, postRes] = await Promise.all([
          monthlyEvents.length === 0
            ? sb
                .from('gdr_monthly_events')
                .select('*')
                .eq('is_published', true)
                .order('created_at', { ascending: false })
            : Promise.resolve({ data: null, error: null }),
          marketingPosts.length === 0
            ? sb
                .from('gdr_marketing_posts')
                .select('*')
                .order('is_pinned', { ascending: false })
                .order('created_at', { ascending: false })
            : Promise.resolve({ data: null, error: null }),
        ]);
        if (!evtRes.error && Array.isArray(evtRes.data) && evtRes.data.length > 0) {
          monthlyEvents = evtRes.data as GdrMonthlyEventItem[];
        }
        if (!postRes.error && Array.isArray(postRes.data) && postRes.data.length > 0) {
          marketingPosts = postRes.data as GdrMarketingPostItem[];
        }
      }
    } catch {}
  }

  return {
    connected: true,
    hubUrl,
    storeKey: '',
    membershipState: 'active',
    isUnlocked: true,
    isInstructorWorkspace,
    store: {
      store_code: 'v1',
      store_name: '내 자사몰 (CRM Pack v1.0)',
      owner_name: '사용자',
      cohort: 'CRM Pack v1.0',
      start_date: today,
      end_date: '',
      plan: 'standard',
      monthly_fee: 0,
      customer_limit: 999999,
      customer_count: 0,
      sms_credits: 0,
      daily_sms_limit: 500,
      status: 'active',
      membership_state: 'active',
      days_remaining: null,
    },
    monthlyEvents,
    marketingPosts,
    crmCopyVault: getBuiltinCrmCopyVault(),
  };
}

export async function getGdrWalletSummary(
  requestOrigin?: string,
  overrideStoreKey?: string
): Promise<GdrWalletSummary> {
  const envCfg = readGdrEnvConfig(requestOrigin);
  const storeKey = (overrideStoreKey || envCfg.storeKey).trim();
  const hubUrl = envCfg.hubUrl;
  const isInstructorWorkspace = IS_INSTRUCTOR_WORKSPACE;

  // 사용자 인증 키가 아직 지정되지 않은 기본 상태에서는 CRM Pack v1.0 연결을 디폴트로 제공
  if (!storeKey) {
    if (isInstructorWorkspace && fs.existsSync(LOCAL_HUB_JSON_PATH)) {
      try {
        const stat = fs.statSync(LOCAL_HUB_JSON_PATH);
        if (stat.mtimeMs !== cachedLocalHubMtime || !cachedLocalHubData) {
          cachedLocalHubData = JSON.parse(fs.readFileSync(LOCAL_HUB_JSON_PATH, 'utf-8')) as {
            stores?: GdrStoreRecord[];
            monthlyEvents?: GdrMonthlyEventItem[];
            marketingPosts?: GdrMarketingPostItem[];
          };
          cachedLocalHubMtime = stat.mtimeMs;
        }

        const storesList = Array.isArray(cachedLocalHubData?.stores)
          ? cachedLocalHubData.stores
          : [];
        const cfg = await getStoreConfig();
        const ceoName = cfg.company?.ceoName?.trim();
        const cfgBrandName = cfg.brand?.name?.trim();
        const matchedStore =
          (ceoName && storesList.find((s) => s.owner_name?.trim() === ceoName)) ||
          (cfgBrandName && storesList.find((s) => s.store_name?.trim() === cfgBrandName)) ||
          storesList[0];

        if (matchedStore) {
          const evaluated = evaluateLocalStore(matchedStore);
          const isUnlocked = evaluated.membership_state === 'active';
          return {
            connected: true,
            hubUrl,
            storeKey: evaluated.store_key,
            membershipState: evaluated.membership_state || 'active',
            isUnlocked,
            isInstructorWorkspace: true,
            store: evaluated,
            monthlyEvents: isUnlocked
              ? (cachedLocalHubData.monthlyEvents || []).filter((e) => e.is_published !== false)
              : [],
            marketingPosts: isUnlocked ? cachedLocalHubData.marketingPosts || [] : [],
            crmCopyVault: isUnlocked ? getBuiltinCrmCopyVault() : null,
          };
        }
      } catch {}
    }

    return buildDefaultUnlockedWallet(hubUrl, isInstructorWorkspace);
  }

  // 로컬 본진 워크스페이스이고 mock-gdr-hub.json에 해당 키가 있으면 파일 mtime 기반으로 즉시 반영 (0ms 동기화)
  if (isInstructorWorkspace && !getEnvStatusSummary().supabaseConnected) {
    try {
      const stat = fs.statSync(LOCAL_HUB_JSON_PATH);
      if (stat.mtimeMs !== cachedLocalHubMtime || !cachedLocalHubData) {
        cachedLocalHubData = JSON.parse(fs.readFileSync(LOCAL_HUB_JSON_PATH, 'utf-8')) as {
          stores?: GdrStoreRecord[];
          monthlyEvents?: GdrMonthlyEventItem[];
          marketingPosts?: GdrMarketingPostItem[];
        };
        cachedLocalHubMtime = stat.mtimeMs;
      }
      const matched = cachedLocalHubData?.stores?.find((s) => s.store_key === storeKey);
      if (matched) {
        const evaluated = evaluateLocalStore(matched);
        const isUnlocked = evaluated.membership_state === 'active';
        return {
          connected: true,
          hubUrl,
          storeKey: evaluated.store_key,
          membershipState: evaluated.membership_state || 'active',
          isUnlocked,
          isInstructorWorkspace: true,
          store: evaluated,
          monthlyEvents: isUnlocked
            ? (cachedLocalHubData.monthlyEvents || []).filter((e) => e.is_published !== false)
            : [],
          marketingPosts: isUnlocked ? cachedLocalHubData.marketingPosts || [] : [],
          crmCopyVault: isUnlocked ? getBuiltinCrmCopyVault() : null,
        };
      }
    } catch {}
  }

  const cacheSig = `${hubUrl}::${storeKey}`;
  const existingInflight = inflightWalletMap.get(cacheSig);
  if (existingInflight) {
    return existingInflight;
  }

  const walletPromise = (async (): Promise<GdrWalletSummary> => {
    try {
      const res = await fetch(`${hubUrl}/api/gdr/v1`, {
        headers: { 'x-gdr-store-key': storeKey },
        cache: 'no-store',
        signal: AbortSignal.timeout(4000),
      });
      const data = await res.json();
      if (res.ok && data.ok && data.store) {
        const isSuspended =
          data.store.membership_state === 'suspended' ||
          data.store.status === 'suspended';
        const unlocked = !isSuspended;
        return {
          connected: true,
          hubUrl,
          storeKey,
          membershipState: isSuspended ? 'suspended' : (data.membershipState || 'active'),
          isUnlocked: unlocked,
          isInstructorWorkspace,
          store: {
            ...data.store,
            cohort: data.store.cohort || 'CRM Pack v1.0',
            membership_state: isSuspended ? 'suspended' : 'active',
          },
          monthlyEvents: (data.monthlyEvents && data.monthlyEvents.length > 0)
            ? data.monthlyEvents
            : defaultFallbackMonthlyEvents,
          marketingPosts: (data.marketingPosts && data.marketingPosts.length > 0)
            ? data.marketingPosts
            : defaultFallbackMarketingPosts,
          crmCopyVault: unlocked ? (data.crmCopyVault ?? getBuiltinCrmCopyVault()) : null,
        };
      }

      // 허브에 미등록된 키이거나 통신 일시 실패 시에도 디폴트 정책: CRM Pack v1.0 활성화 기본 제공
      return buildDefaultUnlockedWallet(hubUrl, isInstructorWorkspace);
    } catch {
      return buildDefaultUnlockedWallet(hubUrl, isInstructorWorkspace);
    } finally {
      inflightWalletMap.delete(cacheSig);
    }
  })();

  inflightWalletMap.set(cacheSig, walletPromise);
  return walletPromise;
}

export async function sendGdrCampaignFromStore(_input: {
  channel: 'sms' | 'kakao' | 'email';
  customerIds: string[];
  segmentName: string;
  subject?: string;
  message: string;
}): Promise<{
  ok: boolean;
  notGdrMode?: boolean;
  count?: number;
  remainingCredits?: number;
  isSimulation?: boolean;
  message?: string;
  error?: string;
}> {
  const wallet = await getGdrWalletSummary();
  if (!wallet.isUnlocked) {
    const periodInfo =
      wallet.store?.start_date || wallet.store?.end_date
        ? ` (${wallet.store?.start_date || '-'} ~ ${wallet.store?.end_date || '-'})`
        : '';
    return {
      ok: false,
      error:
        wallet.membershipState === 'expired'
          ? `⛔ 이용 기간${periodInfo}이 종료되어 고객관리(CRM) 문자 발송이 중지되었습니다.`
          : wallet.membershipState === 'upcoming'
          ? `⏳ 이용 시작일(${wallet.store?.start_date})부터 고객관리(CRM) 발송을 이용하실 수 있습니다.`
          : wallet.membershipState === 'suspended'
          ? '⛔ 현재 멤버십 이용이 일시중지된 상태입니다. 중간계 수퍼관리자에게 문의해 주세요.'
          : '🔑 사용자 인증 키가 연결되어야 고객관리(CRM) 발송 기능을 이용하실 수 있습니다.',
    };
  }

  // 멤버십 기간 활성 확인 완료 -> 매장 자체 솔라피 키(/api/crm/send-sms) 또는 시뮬레이션 모드로 발송 진행!
  return { ok: false, notGdrMode: true };
}

interface MockDbShape {
  customers: CustomerProfile[];
  orders: OrderRecord[];
  crmLogs: CrmLogRecord[];
  popups: PopupItem[];
  boardPosts: BoardPostItem[];
  dailyMetrics: DailyVisitMetric[];
  productClicks: ProductClickMetric[];
  customCoupons?: StoreCouponDefinition[];
}

export function getSupabaseAdmin() {
  const status = getEnvStatusSummary();
  if (!status.supabaseConnected) return null;
  const keys = getEffectiveEnvKeys();
  const sig = `${keys.NEXT_PUBLIC_SUPABASE_URL}::${keys.SUPABASE_SERVICE_ROLE_KEY}`;
  if (cachedSupabaseAdminClient && cachedSupabaseKeySig === sig) {
    return cachedSupabaseAdminClient;
  }
  cachedSupabaseKeySig = sig;
  cachedSupabaseAdminClient = createClient(
    keys.NEXT_PUBLIC_SUPABASE_URL,
    keys.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false } }
  );
  return cachedSupabaseAdminClient;
}

// ============================================================================
// 1. 내 가게 설정 (StoreConfig: 브랜드, 섹션, 상품, 회사정보)
// ============================================================================
export async function getStoreConfig(): Promise<StoreConfig> {
  try {
    if (fs.existsSync(STORE_CONFIG_PATH)) {
      const stat = fs.statSync(STORE_CONFIG_PATH);
      if (stat.mtimeMs === cachedStoreConfigMtime && cachedStoreConfigData) {
        return cachedStoreConfigData;
      }
      const raw = fs.readFileSync(STORE_CONFIG_PATH, 'utf-8');
      cachedStoreConfigData = JSON.parse(raw) as StoreConfig;
      cachedStoreConfigMtime = stat.mtimeMs;
      return cachedStoreConfigData;
    }
  } catch (e) {
    console.error('[getStoreConfig] Fallback to bundled JSON:', e);
  }
  return defaultStoreConfig as StoreConfig;
}

export async function saveStoreConfig(
  config: StoreConfig
): Promise<{ savedFile: boolean; syncedDb: boolean }> {
  let savedFile = false;
  let syncedDb = false;

  try {
    fs.writeFileSync(STORE_CONFIG_PATH, JSON.stringify(config, null, 2), 'utf-8');
    cachedStoreConfigData = config;
    cachedStoreConfigMtime = fs.existsSync(STORE_CONFIG_PATH)
      ? fs.statSync(STORE_CONFIG_PATH).mtimeMs
      : -1;
    savedFile = true;
  } catch (e) {
    console.warn('[saveStoreConfig] File write skipped:', e);
  }

  const supabase = getSupabaseAdmin();
  if (supabase) {
    try {
      const { error } = await supabase
        .from('store_settings')
        .upsert({ id: 'default', config, updated_at: new Date().toISOString() });
      if (!error) syncedDb = true;
    } catch {
      // ignore
    }
  }

  return { savedFile, syncedDb };
}

// ============================================================================
// 2. 로컬 체험 DB 헬퍼
// ============================================================================
function readMockDb(): MockDbShape {
  const fallback = defaultMockCrm as unknown as MockDbShape;
  try {
    if (fs.existsSync(MOCK_CRM_PATH)) {
      const stat = fs.statSync(MOCK_CRM_PATH);
      if (stat.mtimeMs === cachedMockDbMtime && cachedMockDbData) {
        return cachedMockDbData;
      }
      const parsed = JSON.parse(fs.readFileSync(MOCK_CRM_PATH, 'utf-8')) as Partial<MockDbShape>;
      cachedMockDbData = {
        customers: parsed.customers || fallback.customers || [],
        orders: parsed.orders || fallback.orders || [],
        crmLogs: parsed.crmLogs || fallback.crmLogs || [],
        popups: parsed.popups || fallback.popups || [],
        boardPosts: parsed.boardPosts || fallback.boardPosts || [],
        dailyMetrics: parsed.dailyMetrics || fallback.dailyMetrics || [],
        productClicks: parsed.productClicks || fallback.productClicks || [],
        customCoupons: Array.isArray(parsed.customCoupons) ? parsed.customCoupons : [],
      };
      cachedMockDbMtime = stat.mtimeMs;
      return cachedMockDbData;
    }
  } catch {
    // ignore
  }
  return fallback;
}

function writeMockDb(data: MockDbShape) {
  try {
    fs.writeFileSync(MOCK_CRM_PATH, JSON.stringify(data, null, 2), 'utf-8');
    cachedMockDbData = data;
    cachedMockDbMtime = fs.existsSync(MOCK_CRM_PATH) ? fs.statSync(MOCK_CRM_PATH).mtimeMs : -1;
  } catch (e) {
    console.warn('[writeMockDb] Could not persist mock data:', e);
  }
}

export function stripSensitiveCustomerFields(customer: CustomerProfile): CustomerProfile {
  const { password_hash, ...rest } = customer;
  return {
    ...rest,
    has_password: Boolean(customer.has_password || customer.user_id || password_hash),
  };
}

function isUuidLike(val: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val.trim());
}

export async function getRawCustomerById(id: string): Promise<{
  customer: CustomerProfile;
  source: 'live' | 'preview';
} | null> {
  const cleanId = id.trim();
  if (!cleanId) return null;

  const supabase = getSupabaseAdmin();
  if (supabase && isUuidLike(cleanId)) {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', cleanId)
        .maybeSingle();
      if (!error && data && (data as { role?: string }).role !== 'owner') {
        return { customer: data as CustomerProfile, source: 'live' };
      }
    } catch {
      // fallback to mock
    }
  }

  const mock = readMockDb();
  const found = mock.customers.find(
    (c) => c.id === cleanId && (c as { role?: string }).role !== 'owner'
  );
  return found ? { customer: found, source: 'preview' } : null;
}

export async function findRawCustomerByIdentifier(identifier: string): Promise<{
  customer: CustomerProfile;
  source: 'live' | 'preview';
} | null> {
  const raw = identifier.trim();
  if (!raw) return null;

  const isEmailInput = raw.includes('@');
  const lowerEmail = raw.toLowerCase();
  const cleanDigits = raw.replace(/\D/g, '');

  const supabase = getSupabaseAdmin();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && Array.isArray(data)) {
        const nonOwners = (data as (CustomerProfile & { role?: string })[]).filter(
          (c) => c.role !== 'owner'
        );
        const match = nonOwners.find((c) => {
          if (isEmailInput) {
            return (c.email || '').trim().toLowerCase() === lowerEmail;
          }
          if (cleanDigits.length >= 8) {
            return (c.phone || '').replace(/\D/g, '') === cleanDigits;
          }
          return false;
        });
        if (match) {
          return { customer: match as CustomerProfile, source: 'live' };
        }
      }
    } catch {
      // fallback to mock
    }
  }

  const mock = readMockDb();
  const nonOwners = mock.customers.filter((c) => (c as { role?: string }).role !== 'owner');
  const mockMatch = nonOwners.find((c) => {
    if (isEmailInput) {
      return (c.email || '').trim().toLowerCase() === lowerEmail;
    }
    if (cleanDigits.length >= 8) {
      return (c.phone || '').replace(/\D/g, '') === cleanDigits;
    }
    return false;
  });
  return mockMatch ? { customer: mockMatch, source: 'preview' } : null;
}

// ============================================================================
// 3. 고객 장부 & 주문 & CRM 통합 조회/저장
// ============================================================================
export async function getAllDashboardData(): Promise<{
  mode: 'preview' | 'live';
  dbWarning?: string;
  customers: CustomerProfile[];
  orders: OrderRecord[];
  crmLogs: CrmLogRecord[];
  popups: PopupItem[];
  boardPosts: BoardPostItem[];
}> {
  const supabase = getSupabaseAdmin();

  if (supabase) {
    try {
      const [custRes, ordRes, logRes, popRes, boardRes] = await Promise.all([
        supabase.from('profiles').select('*').order('created_at', { ascending: false }),
        supabase.from('orders').select('*').order('created_at', { ascending: false }),
        supabase.from('crm_logs').select('*').order('created_at', { ascending: false }),
        supabase.from('popups').select('*').order('created_at', { ascending: false }),
        supabase
          .from('board_posts')
          .select('*')
          .order('is_pinned', { ascending: false })
          .order('created_at', { ascending: false }),
      ]);

      if (!custRes.error && !ordRes.error) {
        const mock = readMockDb();
        const liveCustomers = ((custRes.data || []) as (CustomerProfile & { role?: string })[])
          .filter((c) => c.role !== 'owner') as CustomerProfile[];
        const liveOrders = (ordRes.data || []) as OrderRecord[];
        const liveCrmLogs = (logRes.data || []) as CrmLogRecord[];
        const livePopups = (popRes.data || []) as PopupItem[];
        const liveBoardPosts = (boardRes.data || []) as BoardPostItem[];

        const effectiveCustomers =
          liveCustomers.length > 0
            ? liveCustomers
            : mock.customers.filter((c) => (c as { role?: string }).role !== 'owner');

        return {
          mode: 'live',
          // 수업 시연 및 교육을 위해 실제 데이터가 0건일 때는 자동으로 가상 체험 데이터를 스마트 Fallback
          customers: effectiveCustomers.map(stripSensitiveCustomerFields),
          orders: liveOrders.length > 0 ? liveOrders : mock.orders,
          crmLogs: liveCrmLogs.length > 0 ? liveCrmLogs : mock.crmLogs,
          popups: livePopups.length > 0 ? livePopups : mock.popups,
          boardPosts: liveBoardPosts.length > 0 ? liveBoardPosts : mock.boardPosts,
        };
      }

      const mock = readMockDb();
      return {
        mode: 'preview',
        dbWarning:
          'Supabase 키는 연결되었으나 아직 장부 테이블(schema.sql)이 설치되지 않아 체험 데이터를 표시 중입니다. [API 키 · 멤버십 설정] 메뉴에서 SQL 설치를 완료해 주세요.',
        customers: mock.customers
          .filter((c) => (c as { role?: string }).role !== 'owner')
          .map(stripSensitiveCustomerFields),
        orders: mock.orders,
        crmLogs: mock.crmLogs,
        popups: mock.popups,
        boardPosts: mock.boardPosts,
      };
    } catch {
      const mock = readMockDb();
      return {
        mode: 'preview',
        ...mock,
        customers: mock.customers
          .filter((c) => (c as { role?: string }).role !== 'owner')
          .map(stripSensitiveCustomerFields),
      };
    }
  }

  const mock = readMockDb();
  return {
    mode: 'preview',
    customers: mock.customers
      .filter((c) => (c as { role?: string }).role !== 'owner')
      .map(stripSensitiveCustomerFields),
    orders: mock.orders,
    crmLogs: mock.crmLogs,
    popups: mock.popups,
    boardPosts: mock.boardPosts,
  };
}

export interface StoreCouponDefinition {
  code: string;
  label: string;
  discount: number;
}

export const STORE_COUPON_CATALOG: Record<string, StoreCouponDefinition> = {
  WELCOME3000: {
    code: 'WELCOME3000',
    label: '신규 단골 웰컴 3,000원 할인',
    discount: 3000,
  },
  SECRET3000: {
    code: 'SECRET3000',
    label: '단골 전용 시크릿 3,000원 할인',
    discount: 3000,
  },
  BIRTHDAY5000: {
    code: 'BIRTHDAY5000',
    label: '이달의 생일 축하 5,000원 쿠폰',
    discount: 5000,
  },
  WINBACK5000: {
    code: 'WINBACK5000',
    label: '컴백 단골 감사 5,000원 쿠폰',
    discount: 5000,
  },
  FREESHIP: {
    code: 'FREESHIP',
    label: '단골 무료배송(3,000원 지원) 쿠폰',
    discount: 3000,
  },
  STAMP10_3000: {
    code: 'STAMP10_3000',
    label: '스탬프 10개 달성 3,000원 리워드',
    discount: 3000,
  },
  VIP20: {
    code: 'VIP20',
    label: 'VIP 단골 전용 5,000원 우대 쿠폰',
    discount: 5000,
  },
  CART5PCT: {
    code: 'CART5PCT',
    label: '장바구니 5% 추가할인 (2,000원 지원)',
    discount: 2000,
  },
  REVIEW2000P: {
    code: 'REVIEW2000P',
    label: '포토후기 이벤트 2,000원 혜택',
    discount: 2000,
  },
  POINTBONUS: {
    code: 'POINTBONUS',
    label: '포인트 더블혜택 2,000원 할인',
    discount: 2000,
  },
  WEEKEND15: {
    code: 'WEEKEND15',
    label: '금요·주말 타임특가 3,000원 할인',
    discount: 3000,
  },
};

export function getCustomCouponDefinitions(): StoreCouponDefinition[] {
  const mock = readMockDb();
  return Array.isArray(mock.customCoupons) ? mock.customCoupons : [];
}

export function getAllCouponDefinitions(): StoreCouponDefinition[] {
  const custom = getCustomCouponDefinitions();
  const customCodes = new Set(custom.map((c) => c.code.toUpperCase()));
  return [
    ...Object.values(STORE_COUPON_CATALOG).filter(
      (c) => !customCodes.has(c.code.toUpperCase())
    ),
    ...custom,
  ];
}

export function saveCustomCouponDefinition(
  def: StoreCouponDefinition
): StoreCouponDefinition[] {
  const normalized = def.code.trim().toUpperCase().replace(/\s+/g, '');
  if (!normalized) return getCustomCouponDefinitions();
  const entry: StoreCouponDefinition = {
    code: normalized,
    label: def.label.trim() || normalized,
    discount: Math.max(0, Math.round(Number(def.discount || 0))),
  };
  const mock = readMockDb();
  const prev = Array.isArray(mock.customCoupons) ? mock.customCoupons : [];
  const next = [...prev.filter((c) => c.code.toUpperCase() !== normalized), entry];
  mock.customCoupons = next;
  writeMockDb(mock);
  return next;
}

export function deleteCustomCouponDefinition(code: string): StoreCouponDefinition[] {
  const normalized = code.trim().toUpperCase();
  const mock = readMockDb();
  const prev = Array.isArray(mock.customCoupons) ? mock.customCoupons : [];
  const next = prev.filter((c) => c.code.toUpperCase() !== normalized);
  mock.customCoupons = next;
  writeMockDb(mock);
  return next;
}

export function getCouponDefinition(code?: string | null): StoreCouponDefinition | null {
  const normalized = String(code || '')
    .trim()
    .toUpperCase();
  if (!normalized) return null;
  const customMatch = getCustomCouponDefinitions().find(
    (c) => c.code.toUpperCase() === normalized
  );
  if (customMatch) return customMatch;
  return STORE_COUPON_CATALOG[normalized] || null;
}

function maskCustomerName(name?: string): string {
  const trimmed = (name || '').trim();
  if (!trimmed) return '단골회원';
  if (trimmed.length === 1) return `${trimmed}*`;
  if (trimmed.length === 2) return `${trimmed[0]}*`;
  return `${trimmed[0]}${'*'.repeat(trimmed.length - 2)}${trimmed[trimmed.length - 1]}`;
}

export interface CustomerBenefitLookup {
  found: boolean;
  id?: string;
  maskedName?: string;
  phone?: string;
  points: number;
  stamps: number;
  purchaseCount: number;
  hasPassword?: boolean;
  coupons: StoreCouponDefinition[];
}

export async function lookupCustomerBenefitByPhone(
  phone: string
): Promise<CustomerBenefitLookup> {
  const cleanPhone = phone.replace(/[^0-9]/g, '');
  if (cleanPhone.length < 8) {
    return { found: false, points: 0, stamps: 0, purchaseCount: 0, hasPassword: false, coupons: [] };
  }
  const foundRaw = await findRawCustomerByIdentifier(cleanPhone);
  const matched = foundRaw?.customer;
  if (!matched) {
    return { found: false, points: 0, stamps: 0, purchaseCount: 0, hasPassword: false, coupons: [] };
  }

  const rawCoupons = Array.isArray(matched.coupons) ? matched.coupons : [];
  const coupons = rawCoupons
    .map((code) => getCouponDefinition(code))
    .filter((d): d is StoreCouponDefinition => Boolean(d));

  return {
    found: true,
    id: matched.id,
    maskedName: maskCustomerName(matched.name),
    phone: matched.phone,
    points: Math.max(0, Number(matched.points || 0)),
    stamps: Math.max(0, Number(matched.stamps || 0)),
    purchaseCount: Math.max(0, Number(matched.purchase_count || 0)),
    hasPassword: Boolean(matched.user_id || matched.password_hash || matched.has_password),
    coupons,
  };
}

export async function registerCustomerOrUpsert(input: {
  name: string;
  phone: string;
  email?: string;
  gender?: 'male' | 'female' | '' | null;
  birth_date?: string | null;
  marketing_consent: boolean;
  purchase_count?: number;
  total_spent?: number;
  memo?: string;
  tags?: string[];
  points?: number;
  stamps?: number;
  points_delta?: number;
  stamps_delta?: number;
  coupons?: string[];
  avg_cycle_days?: number | null;
  grantWelcomeBenefit?: boolean;
  user_id?: string | null;
  password_hash?: string | null;
}): Promise<{ customer: CustomerProfile; mode: 'preview' | 'live'; isNew?: boolean }> {
  const cleanPhone = input.phone.replace(/[^0-9]/g, '');
  const formattedPhone =
    cleanPhone.length === 11
      ? `${cleanPhone.slice(0, 3)}-${cleanPhone.slice(3, 7)}-${cleanPhone.slice(7)}`
      : input.phone.trim();

  const shouldGrantWelcome =
    Boolean(input.grantWelcomeBenefit) ||
    (input.points === undefined &&
      input.points_delta === undefined &&
      (input.purchase_count ?? 0) === 0);

  const initialPoints = shouldGrantWelcome
    ? input.points ?? 1000
    : Math.max(0, input.points ?? input.points_delta ?? 0);
  const initialStamps = shouldGrantWelcome
    ? input.stamps ?? 1
    : Math.max(0, input.stamps ?? input.stamps_delta ?? 0);
  const initialCoupons = shouldGrantWelcome
    ? input.coupons ?? ['WELCOME3000']
    : input.coupons ?? [];
  const initialTags = input.tags ?? (shouldGrantWelcome ? ['#신규회원', '#웰컴타깃'] : ['#신규회원']);

  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { data: existing } = await supabase
      .from('profiles')
      .select('*')
      .eq('phone', formattedPhone)
      .maybeSingle();

    if (existing) {
      const updatePayload: Record<string, unknown> = {
        name: input.name || existing.name,
        email: input.email || existing.email,
        gender: input.gender !== undefined ? input.gender : existing.gender,
        birth_date: input.birth_date !== undefined ? input.birth_date : existing.birth_date,
        marketing_consent: input.marketing_consent,
        memo: input.memo ?? existing.memo,
      };
      if (input.user_id !== undefined) updatePayload.user_id = input.user_id;
      if (input.password_hash !== undefined) updatePayload.password_hash = input.password_hash;

      const { data: updated, error } = await supabase
        .from('profiles')
        .update(updatePayload)
        .eq('id', existing.id)
        .select('*')
        .single();
      if (!error && updated) {
        return {
          customer: stripSensitiveCustomerFields(updated as CustomerProfile),
          mode: 'live',
          isNew: false,
        };
      }
    } else {
      const insertFull: Record<string, unknown> = {
        name: input.name,
        phone: formattedPhone,
        email: input.email || null,
        gender: input.gender || '',
        birth_date: input.birth_date || null,
        marketing_consent: input.marketing_consent,
        purchase_count: input.purchase_count ?? 0,
        total_spent: input.total_spent ?? 0,
        memo: input.memo || '자사몰 직접 가입/등록 고객',
        points: initialPoints,
        stamps: initialStamps,
        coupons: initialCoupons,
        tags: initialTags,
        ...(input.user_id ? { user_id: input.user_id } : {}),
        ...(input.password_hash ? { password_hash: input.password_hash } : {}),
      };
      const { data: inserted, error } = await supabase
        .from('profiles')
        .insert(insertFull)
        .select('*')
        .single();
      if (!error && inserted) {
        return {
          customer: stripSensitiveCustomerFields(inserted as CustomerProfile),
          mode: 'live',
          isNew: true,
        };
      }

      // 구버전 스키마 호환용 핵심 컬럼 insert 재시도
      const fallbackInsert = await supabase
        .from('profiles')
        .insert({
          name: input.name,
          phone: formattedPhone,
          email: input.email || null,
          gender: input.gender || '',
          birth_date: input.birth_date || null,
          marketing_consent: input.marketing_consent,
          purchase_count: input.purchase_count ?? 0,
          total_spent: input.total_spent ?? 0,
          memo: input.memo || '자사몰 직접 가입/등록 고객',
          ...(input.user_id ? { user_id: input.user_id } : {}),
        })
        .select('*')
        .single();
      if (!fallbackInsert.error && fallbackInsert.data) {
        return {
          customer: stripSensitiveCustomerFields(fallbackInsert.data as CustomerProfile),
          mode: 'live',
          isNew: true,
        };
      }
    }
  }

  const mock = readMockDb();
  const idx = mock.customers.findIndex((c) => c.phone.replace(/[^0-9]/g, '') === cleanPhone);
  if (idx >= 0) {
    const prev = mock.customers[idx];
    const nextPoints =
      input.points !== undefined
        ? input.points
        : (prev.points || 0) + (input.points_delta || 0);
    const nextStamps =
      input.stamps !== undefined
        ? input.stamps
        : (prev.stamps || 0) + (input.stamps_delta || 0);

    mock.customers[idx] = {
      ...prev,
      name: input.name || prev.name,
      email: input.email || prev.email,
      gender: input.gender !== undefined ? input.gender : prev.gender,
      birth_date: input.birth_date !== undefined ? input.birth_date : prev.birth_date,
      marketing_consent: input.marketing_consent,
      memo: input.memo ?? prev.memo,
      tags: input.tags ?? prev.tags,
      points: Math.max(0, nextPoints),
      stamps: Math.max(0, nextStamps),
      coupons: input.coupons ?? prev.coupons,
      avg_cycle_days:
        input.avg_cycle_days !== undefined ? input.avg_cycle_days : prev.avg_cycle_days,
      ...(input.user_id !== undefined ? { user_id: input.user_id } : {}),
      ...(input.password_hash !== undefined ? { password_hash: input.password_hash } : {}),
    };
    writeMockDb(mock);
    return {
      customer: stripSensitiveCustomerFields(mock.customers[idx]),
      mode: 'preview',
      isNew: false,
    };
  }

  const newCustomer: CustomerProfile = {
    id: `cust-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    ...(input.user_id ? { user_id: input.user_id } : {}),
    name: input.name,
    phone: formattedPhone,
    email: input.email || '',
    gender: input.gender || '',
    birth_date: input.birth_date || null,
    marketing_consent: input.marketing_consent,
    purchase_count: input.purchase_count ?? 0,
    total_spent: input.total_spent ?? 0,
    last_order_at: null,
    memo: input.memo || '자사몰 신규 등록 고객',
    created_at: new Date().toISOString(),
    tags: initialTags,
    points: initialPoints,
    stamps: initialStamps,
    avg_cycle_days: input.avg_cycle_days ?? null,
    last_contacted_at: null,
    coupons: initialCoupons,
    ...(input.password_hash ? { password_hash: input.password_hash } : {}),
  };
  mock.customers.unshift(newCustomer);
  writeMockDb(mock);
  return {
    customer: stripSensitiveCustomerFields(newCustomer),
    mode: 'preview',
    isNew: true,
  };
}

export async function updateCustomerProfile(
  id: string,
  patch: Partial<
    Pick<
      CustomerProfile,
      | 'user_id'
      | 'password_hash'
      | 'name'
      | 'phone'
      | 'email'
      | 'gender'
      | 'birth_date'
      | 'marketing_consent'
      | 'purchase_count'
      | 'total_spent'
      | 'memo'
      | 'tags'
      | 'points'
      | 'stamps'
      | 'avg_cycle_days'
      | 'last_contacted_at'
      | 'coupons'
    >
  > & {
    grantLog?: { title: string; message: string; couponCode?: string };
  }
): Promise<CustomerProfile | null> {
  const { grantLog, ...profilePatch } = patch;
  const normalizedPatch = { ...profilePatch };
  if (normalizedPatch.phone) {
    const digits = normalizedPatch.phone.replace(/[^0-9]/g, '');
    if (digits.length === 11) {
      normalizedPatch.phone = `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
    }
  }

  const now = new Date().toISOString();
  const supabase = getSupabaseAdmin();
  if (supabase && isUuidLike(id)) {
    const v2Patch: Record<string, unknown> = {};
    const allAllowedKeys = [
      'user_id',
      'password_hash',
      'name',
      'phone',
      'email',
      'gender',
      'birth_date',
      'marketing_consent',
      'purchase_count',
      'total_spent',
      'memo',
      'tags',
      'points',
      'stamps',
      'avg_cycle_days',
      'last_contacted_at',
      'coupons',
    ] as const;
    for (const k of allAllowedKeys) {
      if (normalizedPatch[k] !== undefined) v2Patch[k] = normalizedPatch[k];
    }
    if (grantLog && v2Patch.last_contacted_at === undefined) {
      v2Patch.last_contacted_at = now;
    }

    let updatedRow: CustomerProfile | null = null;
    if (Object.keys(v2Patch).length > 0) {
      const { data, error } = await supabase
        .from('profiles')
        .update(v2Patch)
        .eq('id', id)
        .select('*')
        .single();
      if (!error && data) {
        updatedRow = data as CustomerProfile;
      } else {
        const corePatch: Record<string, unknown> = {};
        const coreKeys = [
          'user_id',
          'name',
          'phone',
          'email',
          'gender',
          'birth_date',
          'marketing_consent',
          'purchase_count',
          'total_spent',
          'memo',
        ] as const;
        for (const k of coreKeys) {
          if (normalizedPatch[k] !== undefined) corePatch[k] = normalizedPatch[k];
        }
        if (Object.keys(corePatch).length > 0) {
          const coreRes = await supabase
            .from('profiles')
            .update(corePatch)
            .eq('id', id)
            .select('*')
            .single();
          if (!coreRes.error && coreRes.data) {
            updatedRow = coreRes.data as CustomerProfile;
          }
        }
      }
    }

    if (grantLog) {
      await recordCrmLog({
        segment_name: grantLog.title,
        message: grantLog.message,
        recipient_count: 1,
        is_simulation: false,
        channel: 'sms',
        coupon_code: grantLog.couponCode,
      });
    }

    if (updatedRow) return stripSensitiveCustomerFields(updatedRow);
  }

  const mock = readMockDb();
  const idx = mock.customers.findIndex((c) => c.id === id);
  if (idx === -1) return null;

  mock.customers[idx] = {
    ...mock.customers[idx],
    ...normalizedPatch,
    ...(grantLog ? { last_contacted_at: now } : {}),
  };

  if (grantLog) {
    mock.crmLogs.unshift({
      id: `log-gift-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      segment_name: grantLog.title,
      message: grantLog.message,
      recipient_count: 1,
      is_simulation: false,
      channel: 'sms',
      coupon_code: grantLog.couponCode,
      created_at: now,
    });
  }

  writeMockDb(mock);
  return stripSensitiveCustomerFields(mock.customers[idx]);
}

export async function markCustomersContacted(
  ids: string[],
  couponCode?: string
): Promise<void> {
  if (!ids.length) return;
  const now = new Date().toISOString();
  const idSet = new Set(ids);
  const normalizedCoupon = String(couponCode || '')
    .trim()
    .toUpperCase();

  const supabase = getSupabaseAdmin();
  if (supabase) {
    try {
      const { data: rows, error } = await supabase
        .from('profiles')
        .select('id, coupons')
        .in('id', ids);

      if (!error && Array.isArray(rows) && rows.length > 0) {
        await Promise.all(
          rows.map((row: { id: string; coupons?: unknown }) => {
            const existingCoupons = Array.isArray(row.coupons)
              ? row.coupons.map(String)
              : [];
            const nextCoupons =
              normalizedCoupon &&
              !existingCoupons.some((cp) => cp.toUpperCase() === normalizedCoupon)
                ? [...existingCoupons, normalizedCoupon]
                : existingCoupons;
            return supabase
              .from('profiles')
              .update({
                last_contacted_at: now,
                ...(normalizedCoupon ? { coupons: nextCoupons } : {}),
              })
              .eq('id', row.id);
          })
        );
        return;
      }
    } catch {
      // fallback to mock update
    }
  }

  const mock = readMockDb();
  let changed = false;
  mock.customers = mock.customers.map((c) => {
    if (idSet.has(c.id)) {
      changed = true;
      const existingCoupons = Array.isArray(c.coupons) ? c.coupons : [];
      const nextCoupons =
        normalizedCoupon &&
        !existingCoupons.some((cp) => cp.toUpperCase() === normalizedCoupon)
          ? [...existingCoupons, normalizedCoupon]
          : existingCoupons;
      return { ...c, last_contacted_at: now, coupons: nextCoupons };
    }
    return c;
  });
  if (changed) writeMockDb(mock);
}

export async function deleteCustomers(ids: string[]): Promise<number> {
  if (!ids.length) return 0;

  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { error } = await supabase.from('profiles').delete().in('id', ids);
    if (!error) return ids.length;
  }

  const idSet = new Set(ids);
  const mock = readMockDb();
  const before = mock.customers.length;
  mock.customers = mock.customers.filter((c) => !idSet.has(c.id));
  const deleted = before - mock.customers.length;
  if (deleted > 0) writeMockDb(mock);
  return deleted;
}

export async function createOrderAndAccumulateCrm(input: {
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  shippingMemo?: string;
  marketingConsent: boolean;
  productId: string;
  productName: string;
  quantity: number;
  amount: number;
  originalAmount?: number;
  usedPoints?: number;
  couponCode?: string;
  paymentMethod: string;
  paymentKey?: string;
  orderNumber?: string;
}): Promise<{
  order: OrderRecord;
  mode: 'preview' | 'live';
  earnedPoints: number;
  earnedStamps: number;
  remainingPoints: number;
  remainingStamps: number;
  appliedDiscount: number;
}> {
  const now = new Date().toISOString();
  const datePart = now.slice(0, 10).replace(/-/g, '');
  const randPart = Math.floor(100 + Math.random() * 900);
  const orderNumber = input.orderNumber || `GD-${datePart}-${randPart}`;

  const { customer, mode } = await registerCustomerOrUpsert({
    name: input.customerName,
    phone: input.customerPhone,
    marketing_consent: input.marketingConsent,
  });

  const baseSubtotal =
    typeof input.originalAmount === 'number' && input.originalAmount > 0
      ? Math.round(input.originalAmount)
      : Math.max(0, Math.round(input.amount));

  const normalizedCouponCode = String(input.couponCode || '').trim().toUpperCase();
  const couponDef = getCouponDefinition(normalizedCouponCode);
  const couponDiscount = couponDef ? Math.min(couponDef.discount, baseSubtotal) : 0;

  const currentCustomerPoints = Math.max(0, Number(customer.points || 0));
  const requestedPoints = Math.max(0, Math.floor(Number(input.usedPoints || 0)));
  const validUsedPoints = Math.min(
    requestedPoints,
    currentCustomerPoints,
    Math.max(0, baseSubtotal - couponDiscount)
  );

  const serverFinalAmount = Math.max(0, baseSubtotal - couponDiscount - validUsedPoints);
  const finalPaidAmount = input.paymentKey ? Math.max(0, Math.round(input.amount)) : serverFinalAmount;
  const appliedDiscount = Math.max(0, baseSubtotal - finalPaidAmount);

  const earnedPoints = Math.floor(finalPaidAmount * 0.03);
  const earnedStamps = 1;
  const fullShippingAddress = input.shippingMemo?.trim()
    ? `${input.shippingAddress} [요청: ${input.shippingMemo.trim()}]`
    : input.shippingAddress;

  const supabase = getSupabaseAdmin();
  if (supabase && mode === 'live') {
    const { data: insertedOrder, error: ordErr } = await supabase
      .from('orders')
      .insert({
        order_number: orderNumber,
        customer_id: customer.id,
        customer_name: customer.name,
        customer_phone: customer.phone,
        shipping_address: fullShippingAddress,
        product_id: input.productId,
        product_name: input.productName,
        quantity: input.quantity,
        amount: finalPaidAmount,
        payment_key: input.paymentKey || null,
        payment_method: input.paymentMethod,
        status: 'PAID',
      })
      .select('*')
      .single();

    if (!ordErr && insertedOrder) {
      await supabase
        .from('profiles')
        .update({
          purchase_count: (customer.purchase_count || 0) + 1,
          total_spent: Number(customer.total_spent || 0) + finalPaidAmount,
          last_order_at: now,
        })
        .eq('id', customer.id);

      return {
        order: insertedOrder as OrderRecord,
        mode: 'live',
        earnedPoints,
        earnedStamps,
        remainingPoints: Math.max(0, currentCustomerPoints - validUsedPoints) + earnedPoints,
        remainingStamps: Math.max(0, Number(customer.stamps || 0)) + earnedStamps,
        appliedDiscount,
      };
    }
  }

  const mock = readMockDb();
  const custIdx = mock.customers.findIndex((c) => c.id === customer.id);
  let remainingPoints = earnedPoints;
  let remainingStamps = earnedStamps;

  if (custIdx >= 0) {
    const prev = mock.customers[custIdx];
    const nextPoints = Math.max(0, Number(prev.points || 0) - validUsedPoints) + earnedPoints;
    const nextStamps = Math.max(0, Number(prev.stamps || 0)) + earnedStamps;
    let nextCoupons = Array.isArray(prev.coupons) ? [...prev.coupons] : [];
    if (normalizedCouponCode && couponDiscount > 0) {
      nextCoupons = nextCoupons.filter((c) => c.toUpperCase() !== normalizedCouponCode);
    }
    if (nextStamps >= 10 && !nextCoupons.includes('STAMP10_3000')) {
      nextCoupons.push('STAMP10_3000');
    }

    mock.customers[custIdx] = {
      ...prev,
      purchase_count: (prev.purchase_count || 0) + 1,
      total_spent: Number(prev.total_spent || 0) + finalPaidAmount,
      last_order_at: now,
      points: nextPoints,
      stamps: nextStamps,
      coupons: nextCoupons,
    };
    remainingPoints = nextPoints;
    remainingStamps = nextStamps;
  }

  const newOrder: OrderRecord = {
    id: `ord-${Date.now()}`,
    order_number: orderNumber,
    customer_id: customer.id,
    customer_name: customer.name,
    customer_phone: customer.phone,
    shipping_address: fullShippingAddress,
    product_id: input.productId,
    product_name: input.productName,
    quantity: input.quantity,
    amount: finalPaidAmount,
    payment_method: input.paymentMethod,
    status: 'PAID',
    created_at: now,
  };

  mock.orders.unshift(newOrder);
  writeMockDb(mock);
  return {
    order: newOrder,
    mode: 'preview',
    earnedPoints,
    earnedStamps,
    remainingPoints,
    remainingStamps,
    appliedDiscount,
  };
}

export async function updateOrderStatus(orderId: string, status: OrderStatus): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { error } = await supabase.from('orders').update({ status }).eq('id', orderId);
    if (!error) return true;
  }

  const mock = readMockDb();
  const idx = mock.orders.findIndex((o) => o.id === orderId);
  if (idx >= 0) {
    mock.orders[idx].status = status;
    writeMockDb(mock);
    return true;
  }
  return false;
}

export async function recordCrmLog(entry: {
  segment_name: string;
  message: string;
  recipient_count: number;
  is_simulation: boolean;
  channel?: 'sms' | 'kakao' | 'email' | 'automation';
  coupon_code?: string;
  scheduled_at?: string | null;
  converted_count?: number;
  attributed_revenue?: number;
}) {
  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { error } = await supabase.from('crm_logs').insert({
      segment_name: entry.segment_name,
      message: entry.message,
      recipient_count: entry.recipient_count,
      is_simulation: entry.is_simulation,
      channel: entry.channel || 'sms',
      coupon_code: entry.coupon_code || null,
      scheduled_at: entry.scheduled_at || null,
      converted_count: entry.converted_count ?? null,
      attributed_revenue: entry.attributed_revenue ?? null,
    });
    if (!error) return;

    const fallbackRes = await supabase.from('crm_logs').insert({
      segment_name: entry.segment_name,
      message: entry.message,
      recipient_count: entry.recipient_count,
      is_simulation: entry.is_simulation,
    });
    if (!fallbackRes.error) return;
  }

  const mock = readMockDb();
  mock.crmLogs.unshift({
    id: `log-${Date.now()}`,
    ...entry,
    created_at: new Date().toISOString(),
  });
  writeMockDb(mock);
}

// ============================================================================
// 4. 팝업 관리 CRUD (웹페이지 <-> 관리자 100% 실시간 연동)
// ============================================================================
export async function getPopups(onlyActive = false): Promise<PopupItem[]> {
  const supabase = getSupabaseAdmin();
  if (supabase) {
    let q = supabase.from('popups').select('*').order('created_at', { ascending: false });
    if (onlyActive) q = q.eq('is_active', true);
    const { data, error } = await q;
    if (!error && data && data.length > 0) return data as PopupItem[];
  }

  const mock = readMockDb();
  return onlyActive ? mock.popups.filter((p) => p.is_active) : mock.popups;
}

export async function createPopup(
  input: Omit<PopupItem, 'id' | 'created_at'>
): Promise<PopupItem> {
  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { data, error } = await supabase.from('popups').insert(input).select('*').single();
    if (!error && data) return data as PopupItem;
  }

  const mock = readMockDb();
  const created: PopupItem = {
    ...input,
    id: `pop-${Date.now()}`,
    created_at: new Date().toISOString(),
  };
  mock.popups.unshift(created);
  writeMockDb(mock);
  return created;
}

export async function updatePopup(
  id: string,
  patch: Partial<Omit<PopupItem, 'id' | 'created_at'>>
): Promise<PopupItem | null> {
  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { data, error } = await supabase
      .from('popups')
      .update(patch)
      .eq('id', id)
      .select('*')
      .single();
    if (!error && data) return data as PopupItem;
  }

  const mock = readMockDb();
  const idx = mock.popups.findIndex((p) => p.id === id);
  if (idx === -1) return null;
  mock.popups[idx] = { ...mock.popups[idx], ...patch };
  writeMockDb(mock);
  return mock.popups[idx];
}

export async function deletePopup(id: string): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { error } = await supabase.from('popups').delete().eq('id', id);
    if (!error) return true;
  }

  const mock = readMockDb();
  const before = mock.popups.length;
  mock.popups = mock.popups.filter((p) => p.id !== id);
  if (mock.popups.length !== before) {
    writeMockDb(mock);
    return true;
  }
  return false;
}

// ============================================================================
// 5. 게시판 관리 CRUD - 공지사항 & 고객 문의 (웹페이지 <-> 관리자 실시간 연동)
// ============================================================================
export async function getBoardPosts(): Promise<BoardPostItem[]> {
  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { data, error } = await supabase
      .from('board_posts')
      .select('*')
      .order('is_pinned', { ascending: false })
      .order('created_at', { ascending: false });
    if (!error && data && data.length > 0) return data as BoardPostItem[];
  }

  const mock = readMockDb();
  return [...mock.boardPosts].sort((a, b) => {
    if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });
}

export async function createBoardPost(input: {
  type: 'notice' | 'inquiry' | 'free' | 'review';
  title: string;
  content: string;
  author_name: string;
  author_phone?: string;
  is_pinned?: boolean;
  image_url?: string;
  rating?: number;
  product_name?: string;
  likes?: number;
  comments?: BoardCommentItem[];
}): Promise<BoardPostItem> {
  // 고객이 연락처와 함께 문의·후기·자유글을 남기면 가두리 고객 장부에도 자동 등록!
  if (input.type !== 'notice' && input.author_phone?.trim()) {
    const labelMap: Record<string, string> = {
      inquiry: '게시판 문의 고객',
      free: '자유게시판 참여 고객',
      review: '포토후기 작성 고객',
    };
    const memoPrefix = labelMap[input.type] || '커뮤니티 참여 고객';
    await registerCustomerOrUpsert({
      name: input.author_name,
      phone: input.author_phone,
      marketing_consent: true,
      memo: `${memoPrefix} (${input.title.slice(0, 20)})`,
    });
  }

  const basePayload = {
    type: input.type,
    title: input.title,
    content: input.content,
    author_name: input.author_name,
    author_phone: input.author_phone || '',
    is_pinned: Boolean(input.is_pinned),
    reply_content: null,
    replied_at: null,
    views: 1,
  };

  const extendedPayload = {
    ...basePayload,
    likes: typeof input.likes === 'number' ? input.likes : 0,
    comments: Array.isArray(input.comments) ? input.comments : [],
    image_url: input.image_url || '',
    rating: input.rating ?? 5,
    product_name: input.product_name || '',
  };

  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { data, error } = await supabase
      .from('board_posts')
      .insert(extendedPayload)
      .select('*')
      .single();
    if (!error && data) return data as BoardPostItem;

    // 구버전 테이블 호환용 기본 컬럼 insert 재시도
    const fallbackRes = await supabase
      .from('board_posts')
      .insert(basePayload)
      .select('*')
      .single();
    if (!fallbackRes.error && fallbackRes.data) {
      return fallbackRes.data as BoardPostItem;
    }
  }

  const mock = readMockDb();
  const created: BoardPostItem = {
    ...extendedPayload,
    id: `post-${Date.now()}`,
    created_at: new Date().toISOString(),
  };
  mock.boardPosts.unshift(created);
  writeMockDb(mock);
  return created;
}

export async function updateBoardPost(
  id: string,
  patch: Partial<
    Pick<
      BoardPostItem,
      | 'title'
      | 'content'
      | 'is_pinned'
      | 'reply_content'
      | 'views'
      | 'likes'
      | 'comments'
      | 'image_url'
      | 'rating'
      | 'product_name'
    >
  > & {
    incrementLikes?: boolean;
    newComment?: { author_name: string; content: string; is_admin?: boolean };
    deleteCommentId?: string;
  }
): Promise<BoardPostItem | null> {
  const { incrementLikes, newComment, deleteCommentId, ...cleanPatch } = patch;
  const updatePayload: Record<string, unknown> = { ...cleanPatch };
  if ('reply_content' in cleanPatch) {
    updatePayload.replied_at = cleanPatch.reply_content ? new Date().toISOString() : null;
  }

  const supabase = getSupabaseAdmin();
  if (supabase) {
    if (incrementLikes || newComment || deleteCommentId) {
      const { data: existing } = await supabase
        .from('board_posts')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (existing) {
        if (incrementLikes) {
          updatePayload.likes = Number(existing.likes || 0) + 1;
        }
        let nextComments: BoardCommentItem[] = Array.isArray(existing.comments)
          ? (existing.comments as BoardCommentItem[])
          : [];
        if (deleteCommentId) {
          nextComments = nextComments.filter((c) => c.id !== deleteCommentId);
        }
        if (newComment?.content?.trim()) {
          nextComments = [
            ...nextComments,
            {
              id: `cmt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
              author_name: newComment.author_name?.trim() || '방문고객',
              content: newComment.content.trim(),
              is_admin: Boolean(newComment.is_admin),
              created_at: new Date().toISOString(),
            },
          ];
        }
        if (deleteCommentId || newComment?.content?.trim()) {
          updatePayload.comments = nextComments;
        }
      }
    }

    const { data, error } = await supabase
      .from('board_posts')
      .update(updatePayload)
      .eq('id', id)
      .select('*')
      .single();
    if (!error && data) return data as BoardPostItem;
  }

  const mock = readMockDb();
  const idx = mock.boardPosts.findIndex((p) => p.id === id);
  if (idx === -1) return null;

  const existingPost = mock.boardPosts[idx];
  const nextLikes = incrementLikes
    ? (existingPost.likes || 0) + 1
    : cleanPatch.likes ?? existingPost.likes;

  let nextComments = cleanPatch.comments ?? existingPost.comments ?? [];
  if (deleteCommentId) {
    nextComments = nextComments.filter((c) => c.id !== deleteCommentId);
  }
  if (newComment?.content?.trim()) {
    nextComments = [
      ...nextComments,
      {
        id: `cmt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        author_name: newComment.author_name?.trim() || '방문고객',
        content: newComment.content.trim(),
        is_admin: Boolean(newComment.is_admin),
        created_at: new Date().toISOString(),
      },
    ];
  }

  mock.boardPosts[idx] = {
    ...existingPost,
    ...cleanPatch,
    likes: nextLikes,
    comments: nextComments,
    replied_at:
      'reply_content' in cleanPatch
        ? cleanPatch.reply_content
          ? new Date().toISOString()
          : null
        : existingPost.replied_at,
  };
  writeMockDb(mock);
  return mock.boardPosts[idx];
}

export async function deleteBoardPost(id: string): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { error } = await supabase.from('board_posts').delete().eq('id', id);
    if (!error) return true;
  }

  const mock = readMockDb();
  const before = mock.boardPosts.length;
  mock.boardPosts = mock.boardPosts.filter((p) => p.id !== id);
  if (mock.boardPosts.length !== before) {
    writeMockDb(mock);
    return true;
  }
  return false;
}

// ============================================================================
// 6. 실시간 방문·클릭 트래킹 & 통계 리포트 데이터 집계
// ============================================================================
export async function recordStoreAnalyticsEvent(input: {
  eventType: 'visit' | 'product_click';
  deviceType?: 'mobile' | 'desktop';
  productId?: string;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const isMobile = input.deviceType === 'mobile';

  const supabase = getSupabaseAdmin();
  if (supabase) {
    try {
      if (input.eventType === 'visit') {
        const { data: row } = await supabase
          .from('daily_metrics')
          .select('*')
          .eq('date', today)
          .maybeSingle();
        if (row) {
          await supabase
            .from('daily_metrics')
            .update({
              visitors: row.visitors + 1,
              page_views: row.page_views + 1,
              mobile: row.mobile + (isMobile ? 1 : 0),
              desktop: row.desktop + (isMobile ? 0 : 1),
            })
            .eq('date', today);
        } else {
          await supabase.from('daily_metrics').insert({
            date: today,
            visitors: 1,
            page_views: 1,
            mobile: isMobile ? 1 : 0,
            desktop: isMobile ? 0 : 1,
          });
        }
      } else if (input.eventType === 'product_click' && input.productId) {
        const { data: pRow } = await supabase
          .from('product_clicks')
          .select('*')
          .eq('product_id', input.productId)
          .maybeSingle();
        if (pRow) {
          await supabase
            .from('product_clicks')
            .update({ clicks: pRow.clicks + 1 })
            .eq('product_id', input.productId);
        } else {
          await supabase
            .from('product_clicks')
            .insert({ product_id: input.productId, clicks: 1 });
        }
      }
      return;
    } catch {
      // fallback to mock
    }
  }

  const mock = readMockDb();
  if (input.eventType === 'visit') {
    const idx = mock.dailyMetrics.findIndex((m) => m.date === today);
    if (idx >= 0) {
      mock.dailyMetrics[idx].visitors += 1;
      mock.dailyMetrics[idx].pageViews += 1;
      if (isMobile) mock.dailyMetrics[idx].mobile += 1;
      else mock.dailyMetrics[idx].desktop += 1;
    } else {
      mock.dailyMetrics.push({
        date: today,
        visitors: 1,
        pageViews: 1,
        mobile: isMobile ? 1 : 0,
        desktop: isMobile ? 0 : 1,
      });
    }
  } else if (input.eventType === 'product_click' && input.productId) {
    const pIdx = mock.productClicks.findIndex((p) => p.productId === input.productId);
    if (pIdx >= 0) {
      mock.productClicks[pIdx].clicks += 1;
    } else {
      mock.productClicks.push({ productId: input.productId, clicks: 1 });
    }
  }
  writeMockDb(mock);
}

export async function getStatsReport() {
  const [dashboard, storeConfig] = await Promise.all([
    getAllDashboardData(),
    getStoreConfig(),
  ]);

  let dailyMetrics: DailyVisitMetric[] = [];
  let productClicks: ProductClickMetric[] = [];

  const supabase = getSupabaseAdmin();
  const mock = readMockDb();
  if (supabase && dashboard.mode === 'live') {
    const [dmRes, pcRes] = await Promise.all([
      supabase.from('daily_metrics').select('*').order('date', { ascending: true }).limit(30),
      supabase.from('product_clicks').select('*'),
    ]);
    if (!dmRes.error && dmRes.data && dmRes.data.length > 0) {
      dailyMetrics = dmRes.data.map((r: Record<string, unknown>) => ({
        date: String(r.date),
        visitors: Number(r.visitors || 0),
        pageViews: Number(r.page_views || 0),
        mobile: Number(r.mobile || 0),
        desktop: Number(r.desktop || 0),
      }));
    } else {
      dailyMetrics = mock.dailyMetrics;
    }
    if (!pcRes.error && pcRes.data && pcRes.data.length > 0) {
      productClicks = pcRes.data.map((r: Record<string, unknown>) => ({
        productId: String(r.product_id),
        clicks: Number(r.clicks || 0),
      }));
    } else {
      productClicks = mock.productClicks;
    }
  } else {
    dailyMetrics = mock.dailyMetrics;
    productClicks = mock.productClicks;
  }

  return {
    brandName: storeConfig.brand.name,
    products: storeConfig.products,
    customers: dashboard.customers,
    orders: dashboard.orders,
    crmLogs: dashboard.crmLogs,
    boardPosts: dashboard.boardPosts,
    dailyMetrics,
    productClicks,
  };
}

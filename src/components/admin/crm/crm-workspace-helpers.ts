import { CustomerProfile } from '@/types/store';
import type { PurchaseExactMode, SmartTargetFilter } from './CRMFilterPanel';
import { getCustomerAge, type SortField } from './CRMUserTable';
import {
  AUTOMATION_RECIPES,
  type AiCopySituation,
  type CrmCustomer,
  type CrmLogItem,
  type CrmTabKey,
  analyzeCustomerLifecycle,
  getEffectiveTags,
  isBirthdayMonth,
  isRecentlyContacted,
  isStampNearGoal,
  matchAutomationRecipeCustomers,
} from './crm-intelligence';

export type CrmSortField = SortField | 'created_at';
export type CrmSortDirection = 'asc' | 'desc';
export type CustomerQuickPresetKey =
  | 'all'
  | 'newbie_0'
  | 'first_1'
  | 'inactive_30d'
  | 'inactive_60d'
  | 'spent_100k'
  | 'loyal_3plus'
  | 'birthday_month'
  | 'replenish_due';
export type CrmWorkspaceSection =
  | 'ledger'
  | 'preset'
  | 'rfm'
  | 'studio'
  | 'loyalty'
  | 'automation'
  | 'roas'
  | 'geo';

export interface CrmTabStats {
  all: number;
  non_buyer: number;
  buyer: number;
  vip: number;
  churn: number;
}

export interface CrmExecutiveBriefing {
  totalRevenue: number;
  roasPercent: number;
  totalConverted: number;
  replenishCount: number;
  expectedReplenishRevenue: number;
  stampNearCount: number;
  autoPendingCount: number;
  presetTargetCount: number;
}

export interface CrmFilterCriteria {
  activeTab: CrmTabKey;
  quickPreset?: CustomerQuickPresetKey;
  searchQuery: string;
  filterGender: Set<string>;
  filterAge: Set<string>;
  filterPurchase: Set<string>;
  customPurchaseN: number | null;
  customPurchaseMode: PurchaseExactMode;
  filterSpent: Set<string>;
  filterConsent: 'all' | 'consented' | 'unconsented';
  filterVisit: 'all' | 'recent30' | 'churn60';
  filterSmartTarget: SmartTargetFilter;
  filterTags: Set<string>;
  excludeRecentContacted: boolean;
  isV2: boolean;
  sortCriteria: { field: CrmSortField; order: CrmSortDirection }[];
  nowMs: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function matchCustomerQuickPreset(
  customer: CrmCustomer,
  preset: CustomerQuickPresetKey,
  nowMs: number
): boolean {
  if (preset === 'all') return true;
  const count = customer.purchase_count || 0;
  const spent = Number(customer.total_spent || 0);
  const lastMs = customer.last_order_at ? new Date(customer.last_order_at).getTime() : NaN;

  if (preset === 'newbie_0') return count === 0;
  if (preset === 'first_1') return count === 1;
  if (preset === 'inactive_30d') {
    return (
      nowMs > 0 &&
      count > 0 &&
      !Number.isNaN(lastMs) &&
      lastMs < nowMs - 30 * DAY_MS &&
      lastMs >= nowMs - 60 * DAY_MS
    );
  }
  if (preset === 'inactive_60d') {
    return (
      nowMs > 0 &&
      count > 0 &&
      !Number.isNaN(lastMs) &&
      lastMs < nowMs - 60 * DAY_MS
    );
  }
  if (preset === 'spent_100k') return spent >= 100000;
  if (preset === 'loyal_3plus') return count >= 3;
  if (preset === 'birthday_month') {
    return nowMs > 0 && isBirthdayMonth(customer.birth_date, nowMs);
  }
  if (preset === 'replenish_due') {
    return nowMs > 0 && analyzeCustomerLifecycle(customer, nowMs).isReplenishDue;
  }
  return true;
}

export function computeCrmTabStats(
  customers: CustomerProfile[],
  nowMs: number
): CrmTabStats {
  const sixtyDaysAgo = nowMs > 0 ? nowMs - 60 * DAY_MS : 0;
  return {
    all: customers.length,
    non_buyer: customers.filter((c) => c.purchase_count === 0).length,
    buyer: customers.filter(
      (c) => c.purchase_count >= 1 && c.purchase_count < 3 && c.total_spent < 100000
    ).length,
    vip: customers.filter(
      (c) => c.purchase_count >= 3 || c.total_spent >= 100000
    ).length,
    churn:
      nowMs > 0
        ? customers.filter(
            (c) =>
              c.purchase_count > 0 &&
              Boolean(c.last_order_at) &&
              new Date(c.last_order_at!).getTime() < sixtyDaysAgo
          ).length
        : 0,
  };
}

export function computeCrmExecutiveBriefing(
  customers: CustomerProfile[],
  crmLogs: CrmLogItem[],
  nowMs: number
): CrmExecutiveBriefing {
  let totalRecipients = 0;
  let totalConverted = 0;
  let totalRevenue = 0;

  for (const log of crmLogs) {
    const cnt = log.recipient_count || 0;
    totalRecipients += cnt;
    const conv =
      typeof log.converted_count === 'number'
        ? log.converted_count
        : Math.round(cnt * 0.25);
    const rev =
      typeof log.attributed_revenue === 'number'
        ? log.attributed_revenue
        : conv * 28000;
    totalConverted += conv;
    totalRevenue += rev;
  }

  const estimatedCost = totalRecipients * 45;
  const roasPercent =
    estimatedCost > 0 ? Math.round((totalRevenue / estimatedCost) * 100) : 0;

  const crmCustomers = customers as CrmCustomer[];
  const lifecycleCache = new Map<string, ReturnType<typeof analyzeCustomerLifecycle>>();
  const getLifecycle = (c: CrmCustomer) => {
    let cached = lifecycleCache.get(c.id);
    if (!cached) {
      cached = analyzeCustomerLifecycle(c, nowMs);
      lifecycleCache.set(c.id, cached);
    }
    return cached;
  };

  const replenishDueCustomers =
    nowMs > 0
      ? crmCustomers.filter((c) => getLifecycle(c).isReplenishDue)
      : [];

  const expectedReplenishRevenue = replenishDueCustomers.reduce((acc, c) => {
    const analysis = getLifecycle(c);
    return acc + Math.max(analysis.aov, 24000);
  }, 0);

  const stampNearCount = crmCustomers.filter((c) => isStampNearGoal(c, 8)).length;

  const autoPendingCustomerIds = new Set<string>();
  if (nowMs > 0) {
    for (const r of AUTOMATION_RECIPES) {
      for (const c of matchAutomationRecipeCustomers(r.id, crmCustomers, nowMs)) {
        autoPendingCustomerIds.add(c.id);
      }
    }
  }

  const presetTargetKeys: CustomerQuickPresetKey[] = [
    'newbie_0',
    'first_1',
    'inactive_30d',
    'inactive_60d',
    'spent_100k',
    'loyal_3plus',
    'birthday_month',
    'replenish_due',
  ];
  const presetTargetIds = new Set<string>();
  if (nowMs > 0) {
    for (const c of crmCustomers.filter((cust) => cust.marketing_consent)) {
      if (presetTargetKeys.some((key) => matchCustomerQuickPreset(c, key, nowMs))) {
        presetTargetIds.add(c.id);
      }
    }
  }

  return {
    totalRevenue,
    roasPercent,
    totalConverted,
    replenishCount: replenishDueCustomers.length,
    expectedReplenishRevenue,
    stampNearCount,
    autoPendingCount: autoPendingCustomerIds.size,
    presetTargetCount: presetTargetIds.size,
  };
}

export function filterAndSortCrmCustomers(
  customers: CustomerProfile[],
  criteria: CrmFilterCriteria
): CrmCustomer[] {
  const {
    activeTab,
    quickPreset = 'all',
    searchQuery,
    filterGender,
    filterAge,
    filterPurchase,
    customPurchaseN,
    customPurchaseMode,
    filterSpent,
    filterConsent,
    filterVisit,
    filterSmartTarget,
    filterTags,
    excludeRecentContacted,
    isV2,
    sortCriteria,
    nowMs,
  } = criteria;

  const thirtyDaysAgo = nowMs > 0 ? nowMs - 30 * DAY_MS : 0;
  const sixtyDaysAgo = nowMs > 0 ? nowMs - 60 * DAY_MS : 0;

  const filtered = (customers as CrmCustomer[]).filter((u) => {
    if (quickPreset !== 'all' && !matchCustomerQuickPreset(u, quickPreset, nowMs)) {
      return false;
    }
    if (activeTab === 'non_buyer' && u.purchase_count !== 0) return false;
    if (
      activeTab === 'buyer' &&
      !(u.purchase_count >= 1 && u.purchase_count < 3 && u.total_spent < 100000)
    ) {
      return false;
    }
    if (
      activeTab === 'vip' &&
      !(u.purchase_count >= 3 || u.total_spent >= 100000)
    ) {
      return false;
    }
    if (
      activeTab === 'churn' &&
      (nowMs === 0 ||
        !(
          u.purchase_count > 0 &&
          u.last_order_at &&
          new Date(u.last_order_at).getTime() < sixtyDaysAgo
        ))
    ) {
      return false;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const tagsStr = isV2 ? getEffectiveTags(u).join(' ').toLowerCase() : '';
      const hit =
        (u.name || '').toLowerCase().includes(q) ||
        (u.phone || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.memo || '').toLowerCase().includes(q) ||
        tagsStr.includes(q);
      if (!hit) return false;
    }

    if (filterGender.size > 0) {
      const g = u.gender === 'male' || u.gender === 'female' ? u.gender : 'unknown';
      if (!filterGender.has(g)) return false;
    }

    if (filterAge.size > 0) {
      const { age } = getCustomerAge(u.birth_date);
      let matched = false;
      if (age === null) {
        matched = filterAge.has('unknown');
      } else {
        if (filterAge.has('20s_under') && age < 30) matched = true;
        if (filterAge.has('30s') && age >= 30 && age <= 39) matched = true;
        if (filterAge.has('40s') && age >= 40 && age <= 49) matched = true;
        if (filterAge.has('50s_plus') && age >= 50) matched = true;
      }
      if (!matched) return false;
    }

    const count = u.purchase_count || 0;
    if (customPurchaseN !== null) {
      if (customPurchaseMode === 'gte' && count < customPurchaseN) return false;
      if (customPurchaseMode === 'eq' && count !== customPurchaseN) return false;
    } else if (filterPurchase.size > 0) {
      let matched = false;
      if (filterPurchase.has('0') && count === 0) matched = true;
      if (filterPurchase.has('1') && count === 1) matched = true;
      if (filterPurchase.has('2to4') && count >= 2 && count <= 4) matched = true;
      if (filterPurchase.has('over5') && count >= 5) matched = true;
      if (!matched) return false;
    }

    const spent = Number(u.total_spent || 0);
    if (filterSpent.size > 0) {
      let matched = false;
      if (filterSpent.has('zero') && spent === 0) matched = true;
      if (filterSpent.has('under50k') && spent > 0 && spent < 50000) matched = true;
      if (filterSpent.has('50k_to_100k') && spent >= 50000 && spent < 100000) {
        matched = true;
      }
      if (filterSpent.has('over100k') && spent >= 100000) matched = true;
      if (!matched) return false;
    }

    if (filterConsent === 'consented' && !u.marketing_consent) return false;
    if (filterConsent === 'unconsented' && u.marketing_consent) return false;

    if (filterVisit === 'recent30' && nowMs > 0) {
      if (!u.last_order_at || new Date(u.last_order_at).getTime() < thirtyDaysAgo) {
        return false;
      }
    } else if (filterVisit === 'churn60' && nowMs > 0) {
      if (
        !(
          u.purchase_count > 0 &&
          u.last_order_at &&
          new Date(u.last_order_at).getTime() < sixtyDaysAgo
        )
      ) {
        return false;
      }
    }

    if (isV2) {
      if (filterSmartTarget === 'replenish' && nowMs > 0) {
        if (!analyzeCustomerLifecycle(u, nowMs).isReplenishDue) return false;
      } else if (filterSmartTarget === 'birthday' && nowMs > 0) {
        if (!isBirthdayMonth(u.birth_date, nowMs)) return false;
      } else if (filterSmartTarget === 'stamp_near') {
        if (!isStampNearGoal(u, 8)) return false;
      }

      if (filterTags.size > 0) {
        const custTags = getEffectiveTags(u);
        const hasAny = Array.from(filterTags).some((t) => custTags.includes(t));
        if (!hasAny) return false;
      }

      if (excludeRecentContacted && nowMs > 0) {
        if (isRecentlyContacted(u, 7, nowMs)) return false;
      }
    }

    return true;
  });

  if (sortCriteria.length === 0) return filtered;

  return [...filtered].sort((a, b) => {
    for (const { field, order } of sortCriteria) {
      let cmp = 0;
      if (field === 'name') {
        cmp = (a.name || '').localeCompare(b.name || '', 'ko-KR');
      } else if (field === 'gender') {
        const rank = { male: 1, female: 2, unknown: 3 };
        const ga = a.gender === 'male' || a.gender === 'female' ? a.gender : 'unknown';
        const gb = b.gender === 'male' || b.gender === 'female' ? b.gender : 'unknown';
        cmp = rank[ga] - rank[gb];
      } else if (field === 'age') {
        const aa = getCustomerAge(a.birth_date).age;
        const ab = getCustomerAge(b.birth_date).age;
        if (aa === null && ab === null) cmp = 0;
        else if (aa === null) return 1;
        else if (ab === null) return -1;
        else cmp = aa - ab;
      } else if (field === 'purchase_count') {
        cmp = (a.purchase_count || 0) - (b.purchase_count || 0);
      } else if (field === 'total_spent') {
        cmp = Number(a.total_spent || 0) - Number(b.total_spent || 0);
      } else if (field === 'created_at') {
        cmp =
          new Date(a.created_at || 0).getTime() -
          new Date(b.created_at || 0).getTime();
      }
      if (cmp !== 0) return order === 'asc' ? cmp : -cmp;
    }
    return 0;
  });
}

export function exportCustomersToCsv(
  customers: CustomerProfile[],
  brandName: string,
  filenameLabel = '고객장부'
) {
  const headers = [
    '이름',
    '성별',
    '생년월일',
    '연령',
    '휴대폰번호',
    '이메일',
    '구매횟수',
    '누적결제액',
    '보유스탬프',
    '보유포인트',
    '성향태그',
    '최근구매일',
    '가입일',
    '마케팅수신동의',
    '메모',
  ];

  const rows = (customers as CrmCustomer[]).map((c) => {
    const { age } = getCustomerAge(c.birth_date);
    return [
      `"${(c.name || '').replace(/"/g, '""')}"`,
      c.gender === 'male' ? '남자' : c.gender === 'female' ? '여자' : '미입력',
      c.birth_date || '',
      age !== null ? `${age}세` : '',
      c.phone || '',
      c.email || '',
      String(c.purchase_count || 0),
      String(c.total_spent || 0),
      String(c.stamps || 0),
      String(c.points || 0),
      `"${getEffectiveTags(c).join(' ').replace(/"/g, '""')}"`,
      c.last_order_at ? c.last_order_at.slice(0, 10) : '',
      c.created_at ? c.created_at.slice(0, 10) : '',
      c.marketing_consent ? '동의' : '거부',
      `"${(c.memo || '').replace(/"/g, '""')}"`,
    ];
  });

  const csvContent =
    '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${brandName}_${filenameLabel}_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function splitCsvRow(line: string): string[] {
  const cols: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cols.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

export interface ParsedCsvCustomerRow {
  name: string;
  phone: string;
  email: string;
  gender: 'male' | 'female' | '';
  birth_date: string | null;
  purchase_count: number;
  total_spent: number;
  points?: number;
  stamps?: number;
  tags?: string[];
  memo: string;
  marketing_consent: boolean;
}

export function parseCustomersFromCsvText(
  text: string
): { ok: true; users: ParsedCsvCustomerRow[] } | { ok: false; error: string } {
  const cleanText = text.replace(/^\uFEFF/, '');
  const lines = cleanText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return { ok: false, error: '가져올 고객 데이터가 없습니다.' };
  }

  const headerCols = splitCsvRow(lines[0]).map((h) => h.replace(/^"|"$/g, '').trim());
  const idxName = headerCols.findIndex((h) => h.includes('이름') || h.toLowerCase() === 'name');
  const idxPhone = headerCols.findIndex(
    (h) =>
      h.includes('휴대폰') ||
      h.includes('연락처') ||
      h.includes('전화') ||
      h.toLowerCase().includes('phone')
  );
  const idxEmail = headerCols.findIndex(
    (h) => h.includes('이메일') || h.toLowerCase().includes('email')
  );
  const idxGender = headerCols.findIndex(
    (h) => h.includes('성별') || h.toLowerCase().includes('gender')
  );
  const idxBirth = headerCols.findIndex(
    (h) => h.includes('생년') || h.toLowerCase().includes('birth')
  );
  const idxCount = headerCols.findIndex((h) => h.includes('구매횟수'));
  const idxSpent = headerCols.findIndex((h) => h.includes('결제액') || h.includes('금액'));
  const idxPoints = headerCols.findIndex((h) => h.includes('포인트'));
  const idxStamps = headerCols.findIndex((h) => h.includes('스탬프'));
  const idxTags = headerCols.findIndex((h) => h.includes('태그'));
  const idxConsent = headerCols.findIndex((h) => h.includes('동의'));
  const idxMemo = headerCols.findIndex((h) => h.includes('메모'));

  if (idxName === -1 || idxPhone === -1) {
    return {
      ok: false,
      error: 'CSV 첫 줄에 [이름], [휴대폰번호(또는 연락처)] 열이 포함되어야 합니다.',
    };
  }

  const users: ParsedCsvCustomerRow[] = lines
    .slice(1)
    .map((line) => {
      const cols = splitCsvRow(line);
      const rawGender = idxGender >= 0 ? cols[idxGender] || '' : '';
      const gender: 'male' | 'female' | '' =
        rawGender === '남' || rawGender === '남자' || rawGender === 'male'
          ? 'male'
          : rawGender === '여' || rawGender === '여자' || rawGender === 'female'
          ? 'female'
          : '';

      const rawConsent = idxConsent >= 0 ? cols[idxConsent] || '' : '동의';
      const marketing_consent =
        rawConsent === '거부' || rawConsent === 'false' || rawConsent === 'N'
          ? false
          : true;

      const rawTags = idxTags >= 0 ? cols[idxTags] || '' : '';
      const tags = rawTags
        ? rawTags
            .split(/\s+/)
            .map((t) => t.trim())
            .filter(Boolean)
        : undefined;

      return {
        name: cols[idxName] || '',
        phone: cols[idxPhone] || '',
        email: idxEmail >= 0 ? cols[idxEmail] || '' : '',
        gender,
        birth_date: idxBirth >= 0 && cols[idxBirth] ? cols[idxBirth] : null,
        purchase_count:
          idxCount >= 0 ? Number((cols[idxCount] || '0').replace(/[^0-9]/g, '')) || 0 : 0,
        total_spent:
          idxSpent >= 0 ? Number((cols[idxSpent] || '0').replace(/[^0-9]/g, '')) || 0 : 0,
        ...(idxPoints >= 0
          ? { points: Number((cols[idxPoints] || '0').replace(/[^0-9]/g, '')) || 0 }
          : {}),
        ...(idxStamps >= 0
          ? { stamps: Number((cols[idxStamps] || '0').replace(/[^0-9]/g, '')) || 0 }
          : {}),
        ...(tags && tags.length > 0 ? { tags } : {}),
        memo: idxMemo >= 0 && cols[idxMemo] ? cols[idxMemo] : 'CSV 일괄 등록 고객',
        marketing_consent,
      };
    })
    .filter((u) => u.name && u.phone);

  if (users.length === 0) {
    return { ok: false, error: '유효한 고객(이름+연락처) 행이 없습니다.' };
  }

  return { ok: true, users };
}

export function getPresetTemplateMapping(preset: CustomerQuickPresetKey): {
  situation: AiCopySituation;
  couponCode: string;
  label: string;
} {
  switch (preset) {
    case 'newbie_0':
      return { situation: 'welcome', couponCode: 'WELCOME3000', label: '🌱 첫 가입·미구매(0회)' };
    case 'first_1':
      return { situation: 'first_repeat', couponCode: 'FREESHIP', label: '🛍️ 첫 구매 고객(1회)' };
    case 'inactive_30d':
      return { situation: 'winback_30d', couponCode: 'SECRET3000', label: '📅 1달(30~59일) 미방문' };
    case 'inactive_60d':
      return { situation: 'winback', couponCode: 'WINBACK5000', label: '💌 2달(60일+) 미방문' };
    case 'spent_100k':
      return { situation: 'high_spender', couponCode: 'VIP20', label: '💎 10만원 이상 우수고객' };
    case 'loyal_3plus':
      return { situation: 'vip_early', couponCode: 'VIP20', label: '👑 3회 이상 단골고객' };
    case 'birthday_month':
      return { situation: 'birthday', couponCode: 'BIRTHDAY5000', label: '🎂 이달의 생일 고객' };
    case 'replenish_due':
      return { situation: 'replenish', couponCode: 'SECRET3000', label: '⏰ 재구매 시기 도래' };
    case 'all':
    default:
      return { situation: 'all_notice', couponCode: 'SECRET3000', label: '전체 고객' };
  }
}

export function getSituationPresetMapping(situation: AiCopySituation): {
  preset: CustomerQuickPresetKey | null;
  couponCode: string;
} {
  switch (situation) {
    case 'all_notice':
      return { preset: 'all', couponCode: 'SECRET3000' };
    case 'welcome':
      return { preset: 'newbie_0', couponCode: 'WELCOME3000' };
    case 'first_repeat':
      return { preset: 'first_1', couponCode: 'FREESHIP' };
    case 'winback_30d':
      return { preset: 'inactive_30d', couponCode: 'SECRET3000' };
    case 'winback':
      return { preset: 'inactive_60d', couponCode: 'WINBACK5000' };
    case 'high_spender':
      return { preset: 'spent_100k', couponCode: 'VIP20' };
    case 'vip_early':
      return { preset: 'loyal_3plus', couponCode: 'VIP20' };
    case 'birthday':
      return { preset: 'birthday_month', couponCode: 'BIRTHDAY5000' };
    case 'replenish':
      return { preset: 'replenish_due', couponCode: 'SECRET3000' };
    case 'weekend_deal':
      return { preset: 'all', couponCode: 'WEEKEND15' };
    case 'rain_weather':
    default:
      return { preset: 'all', couponCode: 'SECRET3000' };
  }
}

export function computeQuickPresetCounts(
  customers: CrmCustomer[],
  nowMs: number
): Record<CustomerQuickPresetKey, number> {
  const consented = customers.filter((c) => c.marketing_consent);
  const counts: Record<CustomerQuickPresetKey, number> = {
    all: consented.length,
    newbie_0: 0,
    first_1: 0,
    inactive_30d: 0,
    inactive_60d: 0,
    spent_100k: 0,
    loyal_3plus: 0,
    birthday_month: 0,
    replenish_due: 0,
  };
  const keys: CustomerQuickPresetKey[] = [
    'newbie_0',
    'first_1',
    'inactive_30d',
    'inactive_60d',
    'spent_100k',
    'loyal_3plus',
    'birthday_month',
    'replenish_due',
  ];
  for (const c of consented) {
    for (const key of keys) {
      if (matchCustomerQuickPreset(c, key, nowMs)) {
        counts[key] += 1;
      }
    }
  }
  return counts;
}

export function resolveMonthlyEventTarget(ev: {
  target_segment?: string;
  title?: string;
  sms_template?: string;
}): {
  preset: CustomerQuickPresetKey;
  presetLabel: string;
  couponCode: string;
} {
  const seg = (ev.target_segment || '').trim();
  const bodyAndTitle = `${ev.title || ''} ${ev.sms_template || ''}`;
  const combined = `${seg} ${bodyAndTitle}`;

  let preset: CustomerQuickPresetKey = 'all';
  let presetLabel = '전체 고객';
  let defaultCoupon = 'SECRET3000';

  if (/미구매|0회|신규/.test(seg) || (/신규/.test(combined) && /웰컴|첫 주문/.test(combined))) {
    preset = 'newbie_0';
    presetLabel = '🌱 첫 가입·미구매(0회)';
    defaultCoupon = 'WELCOME3000';
  } else if (/1회/.test(seg) || /1회 구매/.test(combined)) {
    preset = 'first_1';
    presetLabel = '🛍️ 첫 구매 고객(1회)';
    defaultCoupon = 'FREESHIP';
  } else if (/60일|2달/.test(seg) || /60일/.test(combined)) {
    preset = 'inactive_60d';
    presetLabel = '💌 2달(60일+) 미방문';
    defaultCoupon = 'WINBACK5000';
  } else if (/30일|30~59일|1달/.test(seg) || (/미방문/.test(seg) && !/60일/.test(seg))) {
    preset = 'inactive_30d';
    presetLabel = '📅 1달(30~59일) 미방문';
    defaultCoupon = 'SECRET3000';
  } else if (/10만원|고액|단체/.test(seg) || /단체/.test(combined)) {
    preset = 'spent_100k';
    presetLabel = '💎 10만원 이상 고객';
    defaultCoupon = 'VIP20';
  } else if (/VIP|3회/.test(seg)) {
    preset = 'loyal_3plus';
    presetLabel = '👑 3회 이상 단골고객';
    defaultCoupon = 'VIP20';
  } else if (/생일/.test(seg) || /생일/.test(combined)) {
    preset = 'birthday_month';
    presetLabel = '🎂 이달의 생일 고객';
    defaultCoupon = 'BIRTHDAY5000';
  } else if (/재구매|소진|주기/.test(seg)) {
    preset = 'replenish_due';
    presetLabel = '⏰ 재구매 시기 도래';
    defaultCoupon = 'SECRET3000';
  } else if (/주말|게릴라|금요일/.test(combined)) {
    preset = 'all';
    presetLabel = '전체 고객';
    defaultCoupon = 'WEEKEND15';
  }

  // 본문 문구의 실제 혜택 금액/유형과 쿠폰이 불일치하지 않도록 본문 기준 우선 일치
  let couponCode = defaultCoupon;
  if (/무료배송/.test(bodyAndTitle)) {
    couponCode = 'FREESHIP';
  } else if (/3,000원|3000원/.test(bodyAndTitle)) {
    couponCode = preset === 'newbie_0' ? 'WELCOME3000' : 'SECRET3000';
  } else if (/5,000원|5000원/.test(bodyAndTitle)) {
    couponCode =
      preset === 'birthday_month'
        ? 'BIRTHDAY5000'
        : preset === 'inactive_60d'
        ? 'WINBACK5000'
        : defaultCoupon;
  }

  return { preset, presetLabel, couponCode };
}

/* GADOORY Turnkey Store Engine | License Serial: GDR-WM-A11-B571BDC016CB | Unauthorized redistribution prohibited */
'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { Download, Upload, UserPlus } from 'lucide-react';
import { CustomerProfile } from '@/types/store';
import {
  CRMFilterPanel,
  PurchaseExactMode,
} from '@/components/admin/crm/CRMFilterPanel';
import {
  CRMUserTable,
  ITEMS_PER_PAGE,
  SortField,
} from '@/components/admin/crm/CRMUserTable';
import { CRMDirectSendComposer } from '@/components/admin/crm/CRMDirectSendComposer';
import { CRMRecentLogsSection } from '@/components/admin/crm/CRMRecentLogsSection';
import { CRMExecutiveSummarySection } from '@/components/admin/crm/CRMExecutiveSummarySection';
import {
  CRM_WORKSPACE_META,
  CRMWorkspaceNavSection,
} from '@/components/admin/crm/CRMWorkspaceNavSection';
import {
  AUTOMATION_RECIPES,
  AUTOMATION_RECIPES_STORAGE_KEY,
  AiCopySituation,
  CrmCustomer,
  CrmLogItem,
  CrmPackVersion,
  CrmTabKey,
  collectAllTags,
  countActiveAutomationRecipes,
  generateAiMarketingCopy,
  upsertCouponSnippetInText,
} from '@/components/admin/crm/crm-intelligence';
import {
  CrmWorkspaceSection,
  CustomerQuickPresetKey,
  computeCrmExecutiveBriefing,
  computeQuickPresetCounts,
  exportCustomersToCsv,
  filterAndSortCrmCustomers,
  getPresetTemplateMapping,
  parseCustomersFromCsvText,
  resolveMonthlyEventTarget,
} from '@/components/admin/crm/crm-workspace-helpers';
import { MembershipGateCard } from '@/components/admin/MembershipGateCard';
import { useAdminData } from '@/components/admin/AdminDataProvider';
import { resolveCrmPackTier } from '@/lib/crm-pack-sync';

const CRMAutomationAndRoiHub = dynamic(
  () =>
    import('@/components/admin/crm/CRMAutomationAndRoiHub').then(
      (m) => m.CRMAutomationAndRoiHub
    ),
  { ssr: false }
);
const CRMLoyaltyAndCouponCenter = dynamic(
  () =>
    import('@/components/admin/crm/CRMLoyaltyAndCouponCenter').then(
      (m) => m.CRMLoyaltyAndCouponCenter
    ),
  { ssr: false }
);
const CustomerEditModal = dynamic(
  () => import('@/components/admin/crm/CustomerEditModal').then((m) => m.CustomerEditModal),
  { ssr: false }
);
const OfflinePosKioskModal = dynamic(
  () =>
    import('@/components/admin/crm/OfflinePosKioskModal').then(
      (m) => m.OfflinePosKioskModal
    ),
  { ssr: false }
);

function CrmContent() {
  const searchParams = useSearchParams();
  const initialSegParam = searchParams.get('segment') || 'all';
  const {
    wallet,
    dashboard,
    walletLoading,
    dashboardLoading,
    forcePreviewLock,
    refreshDashboard,
    refreshWallet,
  } = useAdminData();

  const customers = useMemo(
    () => (dashboard?.customers || []) as CrmCustomer[],
    [dashboard?.customers]
  );
  const orders = useMemo(() => dashboard?.orders || [], [dashboard?.orders]);
  const crmLogs = useMemo(
    () => (dashboard?.crmLogs || []) as CrmLogItem[],
    [dashboard?.crmLogs]
  );
  const envStatus = dashboard?.envStatus || null;
  const brandName = dashboard?.brandName || wallet?.brandName || '내 가게';
  const loading = (dashboardLoading && !dashboard) || (walletLoading && !wallet);

  // 수퍼관리자(cohort) 지정 버전 100% 연동
  const packVersion: CrmPackVersion = resolveCrmPackTier(wallet?.store?.cohort);
  const isV2 = packVersion === 'v2';

  const [workspaceTab, setWorkspaceTab] = useState<CrmWorkspaceSection>('ledger');
  const [activeRecipeCount, setActiveRecipeCount] = useState<number>(() =>
    countActiveAutomationRecipes(null)
  );

  // 1번 탭 (수동 · 직접 발송) 조건 필터 · 명단 상태
  const [activeTab, setActiveTab] = useState<CrmTabKey>(() => {
    if (initialSegParam === 'vip') return 'vip';
    if (initialSegParam === 'churn') return 'churn';
    if (initialSegParam === 'newbie') return 'non_buyer';
    return 'all';
  });

  const [filterGender, setFilterGender] = useState<Set<string>>(new Set());
  const [filterAge, setFilterAge] = useState<Set<string>>(new Set());
  const [filterPurchase, setFilterPurchase] = useState<Set<string>>(new Set());
  const [customPurchaseN, setCustomPurchaseN] = useState<number | null>(null);
  const [customPurchaseMode, setCustomPurchaseMode] = useState<PurchaseExactMode>('gte');
  const [filterSpent, setFilterSpent] = useState<Set<string>>(new Set());
  const [filterConsent, setFilterConsent] = useState<'all' | 'consented' | 'unconsented'>(() =>
    initialSegParam === 'consented' ? 'consented' : 'all'
  );
  const [filterVisit, setFilterVisit] = useState<'all' | 'recent30' | 'churn60'>('all');
  const [filterTags, setFilterTags] = useState<Set<string>>(new Set());
  const [excludeRecentContacted, setExcludeRecentContacted] = useState<boolean>(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [currentPage, setCurrentPage] = useState(1);
  const [sortCriteria, setSortCriteria] = useState<{ field: SortField; order: 'asc' | 'desc' }[]>(
    []
  );
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const [manualPrefill, setManualPrefill] = useState<{
    message: string;
    channel?: 'sms' | 'kakao' | 'email';
    couponCode?: string;
    situation?: AiCopySituation;
    eventId?: string;
    nonce: number;
  } | null>(null);

  // 2번 탭 (프리셋 메시지) 전용 프리셋 · 접이식 명단 · 발송 프리필 상태
  const [quickPreset, setQuickPreset] = useState<CustomerQuickPresetKey>('all');
  const [presetSelectedIds, setPresetSelectedIds] = useState<Set<string>>(new Set());
  const [presetSearchQuery, setPresetSearchQuery] = useState('');
  const [presetPage, setPresetPage] = useState(1);
  const [presetSortCriteria, setPresetSortCriteria] = useState<
    { field: SortField; order: 'asc' | 'desc' }[]
  >([]);
  const [isPresetListOpen, setIsPresetListOpen] = useState(false);
  const [presetShowDeleteConfirm, setPresetShowDeleteConfirm] = useState(false);

  const [presetPrefill, setPresetPrefill] = useState<{
    message: string;
    channel?: 'sms' | 'kakao' | 'email';
    couponCode?: string;
    situation?: AiCopySituation;
    eventId?: string;
    nonce: number;
  } | null>(null);

  // 모달 상태 (고객 편집 · 4번 메뉴용 스페셜 포인트 적립 모달)
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [isKioskModalOpen, setIsKioskModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerProfile | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const openSmsHandledRef = useRef(false);
  const segHandledRef = useRef<string | null>(null);

  const loadData = useCallback(async () => {
    await Promise.all([refreshDashboard(), refreshWallet()]);
  }, [refreshDashboard, refreshWallet]);

  const applyPresetOnly = useCallback((preset: CustomerQuickPresetKey) => {
    setQuickPreset(preset);
    setPresetSelectedIds(new Set());
    setPresetSearchQuery('');
    setPresetPage(1);
  }, []);

  useEffect(() => {
    if (walletLoading || dashboardLoading) return;

    if (typeof window !== 'undefined' && searchParams.get('openSms') === '1') {
      if (openSmsHandledRef.current) return;
      openSmsHandledRef.current = true;

      const stored = sessionStorage.getItem('gdr_prefill_sms') || '';
      const rawMeta = sessionStorage.getItem('gdr_prefill_event_meta') || '';
      sessionStorage.removeItem('gdr_prefill_sms');
      sessionStorage.removeItem('gdr_prefill_event_meta');

      let eventCoupon = '';
      let eventId: string | undefined;
      let resolvedPreset: CustomerQuickPresetKey = 'all';
      if (rawMeta) {
        try {
          const parsedMeta = JSON.parse(rawMeta) as {
            id?: string;
            target_segment?: string;
            title?: string;
            sms_template?: string;
          };
          const resolved = resolveMonthlyEventTarget(parsedMeta);
          resolvedPreset = resolved.preset;
          eventCoupon = resolved.couponCode;
          eventId = parsedMeta.id;
        } catch {}
      }

      const finalMsg = stored
        ? eventCoupon
          ? upsertCouponSnippetInText(stored, eventCoupon)
          : stored
        : '';

      if (isV2) {
        applyPresetOnly(resolvedPreset);
        if (finalMsg) {
          setPresetPrefill({
            message: finalMsg,
            couponCode: eventCoupon || undefined,
            eventId,
            nonce: Date.now(),
          });
        }
        setWorkspaceTab('preset');
        setTimeout(() => {
          document
            .getElementById('preset-send-composer')
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 200);
      } else {
        if (finalMsg) {
          setManualPrefill({
            message: finalMsg,
            couponCode: eventCoupon || undefined,
            eventId,
            nonce: Date.now(),
          });
        }
        setWorkspaceTab('ledger');
        setTimeout(() => {
          document
            .getElementById('manual-send-composer')
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 200);
      }
      return;
    }

    if (
      (initialSegParam === 'vip' ||
        initialSegParam === 'churn' ||
        initialSegParam === 'newbie') &&
      segHandledRef.current !== `${initialSegParam}:${isV2}`
    ) {
      segHandledRef.current = `${initialSegParam}:${isV2}`;

      const segConfig: Record<
        'vip' | 'churn' | 'newbie',
        {
          preset: CustomerQuickPresetKey;
          situation: AiCopySituation;
          couponCode: string;
          fallback: string;
        }
      > = {
        vip: {
          preset: 'loyal_3plus',
          situation: 'vip_early',
          couponCode: 'VIP20',
          fallback: `[${brandName}] 우리 매장 VIP #{name} 단골님! 👑`,
        },
        churn: {
          preset: 'inactive_60d',
          situation: 'winback',
          couponCode: 'WINBACK5000',
          fallback: `[${brandName}] #{name} 단골님, 잘 지내고 계신가요? 💌`,
        },
        newbie: {
          preset: 'newbie_0',
          situation: 'welcome',
          couponCode: 'WELCOME3000',
          fallback: `[${brandName}] 단골 등록해 주신 #{name}님 환영합니다! 🌱`,
        },
      };

      const cfg = segConfig[initialSegParam];
      const v = generateAiMarketingCopy({
        brandName,
        situation: cfg.situation,
        tone: 'friendly',
        couponCode: cfg.couponCode,
      })[0];
      const payload = {
        message: v?.body || cfg.fallback,
        couponCode: cfg.couponCode,
        situation: cfg.situation,
        nonce: Date.now(),
      };

      if (isV2) {
        setActiveTab('all');
        applyPresetOnly(cfg.preset);
        setPresetPrefill(payload);
        setWorkspaceTab('preset');
      } else {
        setManualPrefill(payload);
        setWorkspaceTab('ledger');
      }
    }
  }, [
    walletLoading,
    dashboardLoading,
    searchParams,
    initialSegParam,
    brandName,
    isV2,
    applyPresetOnly,
  ]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(AUTOMATION_RECIPES_STORAGE_KEY);
      setActiveRecipeCount(countActiveAutomationRecipes(raw));
    } catch {
      // ignore localStorage errors
    }
  }, [workspaceTab]);

  const [nowMs] = useState(() => Date.now());
  const availableTags = useMemo(() => collectAllTags(customers), [customers]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.removeItem('gdr_crm_pack_version_override');
      } catch {}
    }
    if (!isV2) {
      setWorkspaceTab('ledger');
      setFilterTags(new Set());
      setExcludeRecentContacted(false);
    }
  }, [isV2]);

  const handleQuickMessage = (rawCustomer: CustomerProfile) => {
    const customer = rawCustomer as CrmCustomer;
    setSelectedIds(new Set([customer.id]));
    setManualPrefill({
      message: `[${brandName}] #{name} 단골님 안녕하세요! 항상 찾아주셔서 감사합니다. 오늘도 기분 좋은 하루 보내세요 😊`,
      nonce: Date.now(),
    });
    if (typeof window !== 'undefined') {
      document
        .getElementById('manual-send-composer')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handlePresetQuickMessage = (rawCustomer: CustomerProfile) => {
    const customer = rawCustomer as CrmCustomer;
    setPresetSelectedIds(new Set([customer.id]));
    setPresetPrefill({
      message: `[${brandName}] #{name} 단골님 안녕하세요! 항상 찾아주셔서 감사합니다. 오늘도 기분 좋은 하루 보내세요 😊`,
      nonce: Date.now(),
    });
    if (typeof window !== 'undefined') {
      document
        .getElementById('preset-send-composer')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const briefingSummary = useMemo(
    () => computeCrmExecutiveBriefing(customers, crmLogs, nowMs),
    [customers, crmLogs, nowMs]
  );

  const presetCounts = useMemo(
    () => computeQuickPresetCounts(customers, nowMs),
    [customers, nowMs]
  );

  // 1번 탭: 수동 정밀 필터 + 검색·정렬 명단 (프리셋 상태와 독립)
  const sortedAndFilteredUsers = useMemo(
    () =>
      filterAndSortCrmCustomers(customers, {
        activeTab,
        quickPreset: 'all',
        searchQuery,
        filterGender,
        filterAge,
        filterPurchase,
        customPurchaseN,
        customPurchaseMode,
        filterSpent,
        filterConsent,
        filterVisit,
        filterSmartTarget: 'all',
        filterTags,
        excludeRecentContacted,
        isV2,
        sortCriteria,
        nowMs,
      }),
    [
      customers,
      activeTab,
      searchQuery,
      filterGender,
      filterAge,
      filterPurchase,
      customPurchaseN,
      customPurchaseMode,
      filterSpent,
      filterConsent,
      filterVisit,
      filterTags,
      excludeRecentContacted,
      isV2,
      sortCriteria,
      nowMs,
    ]
  );

  // 2번 탭: 자동선정 프리셋 명단
  const presetMatchedUsers = useMemo(
    () =>
      filterAndSortCrmCustomers(customers, {
        activeTab: 'all',
        quickPreset,
        searchQuery: presetSearchQuery,
        filterGender: new Set(),
        filterAge: new Set(),
        filterPurchase: new Set(),
        customPurchaseN: null,
        customPurchaseMode: 'gte',
        filterSpent: new Set(),
        filterConsent: 'consented',
        filterVisit: 'all',
        filterSmartTarget: 'all',
        filterTags: new Set(),
        excludeRecentContacted: false,
        isV2,
        sortCriteria: presetSortCriteria,
        nowMs,
      }),
    [customers, quickPreset, presetSearchQuery, isV2, presetSortCriteria, nowMs]
  );

  const totalPages = Math.max(1, Math.ceil(sortedAndFilteredUsers.length / ITEMS_PER_PAGE));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedUsers = sortedAndFilteredUsers.slice(
    (safeCurrentPage - 1) * ITEMS_PER_PAGE,
    safeCurrentPage * ITEMS_PER_PAGE
  );

  const presetTotalPages = Math.max(1, Math.ceil(presetMatchedUsers.length / ITEMS_PER_PAGE));
  const safePresetPage = Math.min(presetPage, presetTotalPages);
  const paginatedPresetUsers = presetMatchedUsers.slice(
    (safePresetPage - 1) * ITEMS_PER_PAGE,
    safePresetPage * ITEMS_PER_PAGE
  );

  const handleSort = (field: SortField) => {
    setSortCriteria((prev) => {
      const idx = prev.findIndex((item) => item.field === field);
      if (idx > -1) {
        const current = prev[idx];
        if (current.order === 'asc') {
          const next = [...prev];
          next[idx] = { ...current, order: 'desc' };
          return next;
        }
        return prev.filter((_, i) => i !== idx);
      }
      return [...prev, { field, order: 'asc' }];
    });
  };

  const getSortState = (field: SortField) => {
    const idx = sortCriteria.findIndex((item) => item.field === field);
    if (idx === -1) return null;
    return { priority: idx + 1, order: sortCriteria[idx].order };
  };

  const handlePresetSort = (field: SortField) => {
    setPresetSortCriteria((prev) => {
      const idx = prev.findIndex((item) => item.field === field);
      if (idx > -1) {
        const current = prev[idx];
        if (current.order === 'asc') {
          const next = [...prev];
          next[idx] = { ...current, order: 'desc' };
          return next;
        }
        return prev.filter((_, i) => i !== idx);
      }
      return [...prev, { field, order: 'asc' }];
    });
  };

  const getPresetSortState = (field: SortField) => {
    const idx = presetSortCriteria.findIndex((item) => item.field === field);
    if (idx === -1) return null;
    return { priority: idx + 1, order: presetSortCriteria[idx].order };
  };

  const handleSelectAll = () => {
    if (
      selectedIds.size === sortedAndFilteredUsers.length &&
      sortedAndFilteredUsers.length > 0
    ) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(sortedAndFilteredUsers.map((u) => u.id)));
    }
  };

  const handlePresetSelectAll = () => {
    if (
      presetSelectedIds.size === presetMatchedUsers.length &&
      presetMatchedUsers.length > 0
    ) {
      setPresetSelectedIds(new Set());
    } else {
      setPresetSelectedIds(new Set(presetMatchedUsers.map((u) => u.id)));
    }
  };

  const handleDeleteCustomersBySet = async (
    targetSet: Set<string>,
    onDone: () => void
  ) => {
    if (targetSet.size === 0) return;
    const ids = Array.from(targetSet).join(',');
    const res = await fetch(`/api/customers?ids=${encodeURIComponent(ids)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      onDone();
      await loadData();
    } else {
      alert('고객 삭제 중 오류가 발생했습니다.');
    }
  };

  const handleDownloadCsv = () => {
    exportCustomersToCsv(sortedAndFilteredUsers, brandName, '고객관리');
  };

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const text = await file.text();
    const parsed = parseCustomersFromCsvText(text);
    if (!parsed.ok) {
      alert(parsed.error);
      e.target.value = '';
      return;
    }

    const res = await fetch('/api/customers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ users: parsed.users }),
    });
    const data = await res.json();
    if (res.ok) {
      alert(data.message);
      await loadData();
    } else {
      alert(data.error || 'CSV 가져오기에 실패했습니다.');
    }
    e.target.value = '';
  };

  const filteredIds = useMemo(
    () => sortedAndFilteredUsers.map((u) => u.id),
    [sortedAndFilteredUsers]
  );

  const targetCustomers = useMemo(() => {
    if (selectedIds.size > 0) {
      return customers.filter((c) => selectedIds.has(c.id));
    }
    return sortedAndFilteredUsers;
  }, [customers, selectedIds, sortedAndFilteredUsers]);

  const manualSegmentLabel = useMemo(() => {
    const parts: string[] = ['수동 직접 발송'];
    if (filterGender.size > 0) parts.push(`성별(${Array.from(filterGender).join('/')})`);
    if (filterAge.size > 0) parts.push(`연령(${Array.from(filterAge).join('/')})`);
    if (customPurchaseN !== null) {
      parts.push(
        `${customPurchaseN}회${customPurchaseMode === 'gte' ? '이상' : '일치'} 구매자`
      );
    } else if (filterPurchase.size > 0) {
      parts.push(`구매구분(${Array.from(filterPurchase).join('/')})`);
    }
    if (isV2 && filterTags.size > 0) {
      parts.push(Array.from(filterTags).join(' '));
    }
    return parts.join(' · ');
  }, [
    filterGender,
    filterAge,
    customPurchaseN,
    customPurchaseMode,
    filterPurchase,
    isV2,
    filterTags,
  ]);

  const presetFilteredIds = useMemo(
    () => presetMatchedUsers.map((u) => u.id),
    [presetMatchedUsers]
  );

  const presetTargetCustomers = useMemo(() => {
    if (presetSelectedIds.size > 0) {
      return customers.filter((c) => presetSelectedIds.has(c.id));
    }
    return presetMatchedUsers;
  }, [customers, presetSelectedIds, presetMatchedUsers]);

  const presetSegmentLabel = useMemo(
    () =>
      quickPreset !== 'all'
        ? `프리셋 · ${getPresetTemplateMapping(quickPreset).label}`
        : '프리셋 · 전체 단골',
    [quickPreset]
  );

  const isMembershipUnlocked = (wallet ? Boolean(wallet.isUnlocked) : true) && !forcePreviewLock;
  const packVerLabel = isV2 ? 'v2.0 Pro' : 'v1.0';
  const daysLeft = wallet?.store?.days_remaining;
  const monthlyEventCount = wallet?.monthlyEvents?.length || 0;

  if (loading) {
    return (
      <div className="p-8 text-sm font-semibold text-gray-500">
        고객관리 CRM 및 이용 권한을 확인하는 중...
      </div>
    );
  }

  if (!isMembershipUnlocked) {
    return (
      <MembershipGateCard
        wallet={wallet}
        isPreviewSimulatingLock={forcePreviewLock}
        onUnlocked={loadData}
      />
    );
  }

  const activeWorkspaceMeta = CRM_WORKSPACE_META[workspaceTab] || CRM_WORKSPACE_META.ledger;

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-16">
      {/* SECTION 01 : 실시간 CRM 핵심 현황판 */}
      <CRMExecutiveSummarySection
        isV2={isV2}
        packVerLabel={packVerLabel}
        daysLeft={daysLeft}
        customerCount={customers.length}
        activeRecipeCount={activeRecipeCount}
        monthlyEventCount={monthlyEventCount}
        briefingSummary={briefingSummary}
        onSelectWorkspace={setWorkspaceTab}
      />

      {/* SECTION 02 : 4대 단골관리 핵심 메뉴 (상호배타 구조) */}
      {isV2 && (
        <CRMWorkspaceNavSection
          workspaceTab={workspaceTab}
          onSelectWorkspace={setWorkspaceTab}
          customerCount={customers.length}
          stampNearCount={briefingSummary.stampNearCount}
          activeRecipeCount={activeRecipeCount}
          totalRecipeCount={AUTOMATION_RECIPES.length}
          monthlyEventCount={monthlyEventCount}
        />
      )}

      {/* SECTION 03 : 선택된 메뉴 작업 공간 */}
      <section className="overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-sm">
        {/* Level 1 통일 헤더 바 */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-100/90 px-5 py-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center rounded-md bg-slate-900 px-2.5 py-1 text-[10px] font-black tracking-wider text-white uppercase">
              SECTION 03
            </span>
            <h1 className="text-sm font-black text-slate-900">
              {activeWorkspaceMeta.title}
            </h1>
            <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-extrabold text-indigo-700">
              {activeWorkspaceMeta.num}
            </span>
          </div>
          <p className="text-[11px] font-semibold text-slate-500">
            {activeWorkspaceMeta.desc}
          </p>
        </div>

        {/* 작업 공간 본문 */}
        <div className="p-5 sm:p-6">
          {/* 1번 메뉴: 수동 · 직접 발송 */}
          {(!isV2 || workspaceTab === 'ledger') && (
            <div className="space-y-6">
              {/* STEP 1 : 성별·연령·구매횟수 등 수동 조건 선택 + 고객 추가/엑셀 */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-indigo-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                      STEP 1
                    </span>
                    <h3 className="text-xs sm:text-sm font-black text-slate-900">
                      발송할 고객 조건 선택 (성별 · 연령별 · 구매횟수 · 결제금액)
                    </h3>
                  </div>

                  {/* 고객 등록 · 엑셀 보조 도구 */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCustomer(null);
                        setIsCustomerModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-bold shadow-xs transition cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>고객 추가</span>
                    </button>
                    <input
                      type="file"
                      accept=".csv"
                      ref={fileInputRef}
                      onChange={handleImportCsv}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 text-gray-700 px-3 py-1.5 text-xs font-semibold transition cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>엑셀 가져오기</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadCsv}
                      className="inline-flex items-center gap-1 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 text-gray-700 px-3 py-1.5 text-xs font-semibold transition cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>엑셀 다운로드</span>
                    </button>
                  </div>
                </div>

                {activeTab !== 'all' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-2.5 text-xs">
                    <span className="font-extrabold text-indigo-950">
                      {activeTab === 'vip'
                        ? '👑 현재 종합 대시보드 [VIP 단골]만 우선 추려진 상태입니다.'
                        : activeTab === 'churn'
                        ? '🚨 현재 종합 대시보드 [60일 이탈위기 단골]만 우선 추려진 상태입니다.'
                        : '🌱 현재 [비구매 신규 회원]만 우선 추려진 상태입니다.'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('all');
                        setSelectedIds(new Set());
                        setCurrentPage(1);
                      }}
                      className="rounded-lg border border-indigo-300 bg-white px-2.5 py-1 text-[11px] font-extrabold text-indigo-700 hover:bg-indigo-600 hover:text-white transition cursor-pointer"
                    >
                      전체 고객 보기로 해제
                    </button>
                  </div>
                )}

                <CRMFilterPanel
                  filterGender={filterGender}
                  setFilterGender={setFilterGender}
                  filterAge={filterAge}
                  setFilterAge={setFilterAge}
                  filterPurchase={filterPurchase}
                  setFilterPurchase={setFilterPurchase}
                  customPurchaseN={customPurchaseN}
                  setCustomPurchaseN={setCustomPurchaseN}
                  customPurchaseMode={customPurchaseMode}
                  setCustomPurchaseMode={setCustomPurchaseMode}
                  filterSpent={filterSpent}
                  setFilterSpent={setFilterSpent}
                  filterConsent={filterConsent}
                  setFilterConsent={setFilterConsent}
                  filterVisit={filterVisit}
                  setFilterVisit={setFilterVisit}
                  onFilterChanged={() => {
                    setSelectedIds(new Set());
                    setCurrentPage(1);
                  }}
                  matchedCount={sortedAndFilteredUsers.length}
                  packVersion={packVersion}
                  availableTags={availableTags}
                  filterTags={filterTags}
                  setFilterTags={setFilterTags}
                  excludeRecentContacted={excludeRecentContacted}
                  setExcludeRecentContacted={setExcludeRecentContacted}
                  extraActiveCount={activeTab !== 'all' ? 1 : 0}
                  onResetAllExtra={() => {
                    setActiveTab('all');
                  }}
                />
              </div>

              {/* STEP 2 : 선택된 손님 명단 */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-indigo-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                      STEP 2
                    </span>
                    <h3 className="text-xs sm:text-sm font-black text-slate-900">
                      선택된 손님 명단 ({sortedAndFilteredUsers.length}명)
                    </h3>
                  </div>
                  <span className="text-[11px] font-medium text-slate-500">
                    체크박스로 특정 손님만 다시 고르거나 전체에게 바로 보낼 수 있습니다
                  </span>
                </div>

                <CRMUserTable
                  activeTab={activeTab}
                  sortedAndFilteredUsers={sortedAndFilteredUsers}
                  paginatedUsers={paginatedUsers}
                  isLoading={loading}
                  selectedIds={selectedIds}
                  setSelectedIds={setSelectedIds}
                  searchQuery={searchQuery}
                  setSearchQuery={setSearchQuery}
                  currentPage={currentPage}
                  setCurrentPage={setCurrentPage}
                  totalPages={totalPages}
                  sortCriteria={sortCriteria}
                  setSortCriteria={setSortCriteria}
                  handleSort={handleSort}
                  getSortState={getSortState}
                  handleSelectAll={handleSelectAll}
                  showDeleteConfirm={showDeleteConfirm}
                  setShowDeleteConfirm={setShowDeleteConfirm}
                  handleDeleteUsers={() =>
                    handleDeleteCustomersBySet(selectedIds, () => {
                      setSelectedIds(new Set());
                      setShowDeleteConfirm(false);
                    })
                  }
                  onEditCustomer={(cust) => {
                    setEditingCustomer(cust);
                    setIsCustomerModalOpen(true);
                  }}
                  packVersion={packVersion}
                  onQuickMessage={handleQuickMessage}
                />
              </div>

              {/* STEP 3 : 선택한 고객에게 메시지 직접 작성 · 발송 */}
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/30 p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-100 pb-2.5">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-indigo-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                      STEP 3
                    </span>
                    <h3 className="text-xs sm:text-sm font-black text-slate-900">
                      선택한 고객에게 메시지 직접 작성 · 발송
                    </h3>
                  </div>
                  <span className="text-[11px] font-medium text-slate-500">
                    카카오톡 · 문자 · 이메일 중 고르고 기본 문구 뼈대를 골라 내 말투로 수정해 바로 발송하세요
                  </span>
                </div>

                <CRMDirectSendComposer
                  mode="manual"
                  composerId="manual-send-composer"
                  brandName={brandName}
                  solapiConnected={Boolean(envStatus?.solapiConnected)}
                  selectedIds={selectedIds}
                  filteredIds={filteredIds}
                  targetCustomers={targetCustomers}
                  segmentLabel={manualSegmentLabel}
                  packVersion={packVersion}
                  externalPrefill={manualPrefill}
                  onSent={loadData}
                />
              </div>

              {/* STEP 4 : 최근 발송 내역 (첫 페이지 하단 배치) */}
              <CRMRecentLogsSection crmLogs={crmLogs} />
            </div>
          )}

          {/* 2번 메뉴: 프리셋 메시지 (v2.0 전용 · 단일 화면 통합) */}
          {isV2 &&
            (workspaceTab === 'preset' ||
              workspaceTab === 'studio' ||
              workspaceTab === 'rfm') && (
              <CRMDirectSendComposer
                mode="preset"
                composerId="preset-send-composer"
                brandName={brandName}
                solapiConnected={Boolean(envStatus?.solapiConnected)}
                selectedIds={presetSelectedIds}
                filteredIds={presetFilteredIds}
                targetCustomers={presetTargetCustomers}
                segmentLabel={presetSegmentLabel}
                packVersion={packVersion}
                monthlyEvents={wallet?.monthlyEvents}
                activeQuickPreset={quickPreset}
                presetCounts={presetCounts}
                isRecipientListOpen={isPresetListOpen}
                onToggleRecipientList={() => setIsPresetListOpen((v) => !v)}
                onClearSelectedIds={() => setPresetSelectedIds(new Set())}
                onApplyRecommendedPreset={applyPresetOnly}
                externalPrefill={presetPrefill}
                onSent={loadData}
                recipientListContent={
                  <CRMUserTable
                    activeTab="all"
                    sortedAndFilteredUsers={presetMatchedUsers}
                    paginatedUsers={paginatedPresetUsers}
                    isLoading={loading}
                    selectedIds={presetSelectedIds}
                    setSelectedIds={setPresetSelectedIds}
                    searchQuery={presetSearchQuery}
                    setSearchQuery={(q) => {
                      setPresetSearchQuery(q);
                      setPresetPage(1);
                    }}
                    currentPage={safePresetPage}
                    setCurrentPage={setPresetPage}
                    totalPages={presetTotalPages}
                    sortCriteria={presetSortCriteria}
                    setSortCriteria={setPresetSortCriteria}
                    handleSort={handlePresetSort}
                    getSortState={getPresetSortState}
                    handleSelectAll={handlePresetSelectAll}
                    showDeleteConfirm={presetShowDeleteConfirm}
                    setShowDeleteConfirm={setPresetShowDeleteConfirm}
                    handleDeleteUsers={() =>
                      handleDeleteCustomersBySet(presetSelectedIds, () => {
                        setPresetSelectedIds(new Set());
                        setPresetShowDeleteConfirm(false);
                      })
                    }
                    onEditCustomer={(cust) => {
                      setEditingCustomer(cust);
                      setIsCustomerModalOpen(true);
                    }}
                    packVersion={packVersion}
                    onQuickMessage={handlePresetQuickMessage}
                  />
                }
              />
            )}

          {/* 3번 메뉴: 선택형 자동 메시지 (v2.0 전용) */}
          {isV2 &&
            (workspaceTab === 'automation' ||
              workspaceTab === 'roas' ||
              workspaceTab === 'geo') && (
              <CRMAutomationAndRoiHub
                brandName={brandName}
                customers={customers}
                onExecuted={loadData}
                onActiveCountChange={setActiveRecipeCount}
                onSelectCustomer={(cust) => {
                  setEditingCustomer(cust);
                  setIsCustomerModalOpen(true);
                }}
              />
            )}

          {/* 4번 메뉴: 쿠폰 · 포인트 관리 (v2.0 전용) */}
          {isV2 && workspaceTab === 'loyalty' && (
            <CRMLoyaltyAndCouponCenter
              customers={customers}
              brandName={brandName}
              onCustomerUpdated={loadData}
              onOpenKiosk={() => setIsKioskModalOpen(true)}
            />
          )}
        </div>
      </section>

      {/* 고객 상세·수정 모달 */}
      {isCustomerModalOpen && (
        <CustomerEditModal
          isOpen={isCustomerModalOpen}
          onClose={() => {
            setIsCustomerModalOpen(false);
            setEditingCustomer(null);
          }}
          editingCustomer={editingCustomer}
          onSaved={loadData}
          packVersion={packVersion}
          orders={orders}
          crmLogs={crmLogs}
        />
      )}

      {/* 4번 메뉴용 스페셜 포인트 지급 모달 */}
      {isV2 && isKioskModalOpen && (
        <OfflinePosKioskModal
          isOpen={isKioskModalOpen}
          onClose={() => setIsKioskModalOpen(false)}
          brandName={brandName}
          onSaved={loadData}
          customers={customers}
          initialCustomer={null}
        />
      )}
    </div>
  );
}

export default function AdminCrmPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-gray-500">고객관리 CRM 로딩 중...</div>}>
      <CrmContent />
    </Suspense>
  );
}

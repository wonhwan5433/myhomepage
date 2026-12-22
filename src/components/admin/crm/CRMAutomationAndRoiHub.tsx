'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Send,
  CheckCircle2,
  Ticket,
  CalendarClock,
  RotateCcw,
  Users,
  Mail,
  MessageCircle,
  MessageSquare,
  Check,
  Sparkles,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import {
  AUTOMATION_RECIPES,
  AUTOMATION_RECIPES_STORAGE_KEY,
  AutomationChannel,
  AutomationRecipeDef,
  CATEGORY_STYLE_MAP,
  CHANNEL_OPTIONS,
  CrmCustomer,
  DEFAULT_ENABLED_RECIPES,
  RecipeCustomConfig,
  SECRET_COUPON_PRESETS,
  SecretCouponPreset,
  TIME_PRESETS,
  TRIGGER_TIMING_PRESETS,
  analyzeCustomerLifecycle,
  buildScheduleLabel,
  format24hToKoreanTime,
  formatAdvertisingCompliance,
  getRecipeMessageTemplates,
  isRestrictedNightTime,
  loadMergedCouponPresets,
  matchAutomationRecipeCustomers,
  mergeEnabledRecipes,
  parseScheduleParts,
  resolveEffectiveRecipeConfig,
  upsertCouponSnippetInText,
} from './crm-intelligence';

interface CRMAutomationAndRoiHubProps {
  brandName: string;
  customers: CrmCustomer[];
  onExecuted: () => Promise<void> | void;
  onSelectCustomer?: (customer: CrmCustomer) => void;
  onActiveCountChange?: (count: number) => void;
}

const STORAGE_KEY_RECIPE_CUSTOM = 'gadoory_crm_recipe_custom_v3';
const TARGET_ITEMS_PER_PAGE = 10;

function describeAutomationMatchReason(
  recipeId: AutomationRecipeDef['id'],
  customer: CrmCustomer,
  nowMs: number
): string {
  const analysis = analyzeCustomerLifecycle(customer, nowMs);
  switch (recipeId) {
    case 'welcome_3d':
      return '신규 가입 · 아직 미구매 (0회)';
    case 'replenish_due':
      return analysis.nextExpectedLabel || `평균 ${analysis.cycleDays}일 주기 도래`;
    case 'birthday_month':
      return customer.birth_date
        ? `이번 달 생일 (${customer.birth_date})`
        : '이번 달 생일 고객';
    case 'winback_60d':
      return analysis.daysSinceLastOrder !== null
        ? `마지막 구매 ${analysis.daysSinceLastOrder}일 경과`
        : '60일 이상 미방문';
    case 'review_request_3d':
      return analysis.daysSinceLastOrder !== null
        ? `최근 ${analysis.daysSinceLastOrder}일 전 구매 완료`
        : '최근 21일 내 구매 완료';
    case 'point_expiry_fomo':
      return `도장 ${customer.stamps || 0}/10 · ${(customer.points || 0).toLocaleString()}P 보유`;
  }
}

export function CRMAutomationAndRoiHub({
  brandName,
  customers,
  onExecuted,
  onSelectCustomer,
  onActiveCountChange,
}: CRMAutomationAndRoiHubProps) {
  const [nowMs, setNowMs] = useState<number>(0);
  const [enabledRecipes, setEnabledRecipes] = useState<Record<string, boolean>>(
    DEFAULT_ENABLED_RECIPES
  );
  const [recipeCustomMap, setRecipeCustomMap] = useState<
    Partial<Record<AutomationRecipeDef['id'], RecipeCustomConfig>>
  >({});
  const [selectedRecipeId, setSelectedRecipeId] = useState<AutomationRecipeDef['id']>('welcome_3d');
  const [isTargetListOpen, setIsTargetListOpen] = useState<boolean>(false);
  const [targetListPage, setTargetListPage] = useState<number>(1);
  const [couponPresets, setCouponPresets] = useState<SecretCouponPreset[]>(SECRET_COUPON_PRESETS);

  const [runningRecipeId, setRunningRecipeId] = useState<string | null>(null);
  const [recipeFeedback, setRecipeFeedback] = useState<{
    id: string;
    ok: boolean;
    msg: string;
  } | null>(null);

  useEffect(() => {
    setNowMs(Date.now());
    try {
      const raw = localStorage.getItem(AUTOMATION_RECIPES_STORAGE_KEY);
      if (raw) {
        setEnabledRecipes(mergeEnabledRecipes(raw));
      }
      const rawCustom = localStorage.getItem(STORAGE_KEY_RECIPE_CUSTOM);
      if (rawCustom) {
        setRecipeCustomMap(JSON.parse(rawCustom));
      }
    } catch {
      // ignore storage errors
    }

    const syncCoupons = () => setCouponPresets(loadMergedCouponPresets());
    syncCoupons();
    window.addEventListener('storage', syncCoupons);
    window.addEventListener('gdr-custom-coupons-updated', syncCoupons);
    return () => {
      window.removeEventListener('storage', syncCoupons);
      window.removeEventListener('gdr-custom-coupons-updated', syncCoupons);
    };
  }, []);

  const activeCount = useMemo(
    () => AUTOMATION_RECIPES.filter((r) => Boolean(enabledRecipes[r.id])).length,
    [enabledRecipes]
  );

  useEffect(() => {
    onActiveCountChange?.(activeCount);
  }, [activeCount, onActiveCountChange]);

  const persistEnabledRecipes = (next: Record<string, boolean>) => {
    setEnabledRecipes(next);
    try {
      localStorage.setItem(AUTOMATION_RECIPES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const toggleRecipe = (id: AutomationRecipeDef['id']) => {
    const nextState = !enabledRecipes[id];
    persistEnabledRecipes({ ...enabledRecipes, [id]: nextState });
    setSelectedRecipeId(id);
    setTargetListPage(1);
  };

  const persistRecipeCustomMap = (
    nextMap: Partial<Record<AutomationRecipeDef['id'], RecipeCustomConfig>>
  ) => {
    setRecipeCustomMap(nextMap);
    try {
      localStorage.setItem(STORAGE_KEY_RECIPE_CUSTOM, JSON.stringify(nextMap));
    } catch {
      // ignore
    }
  };

  const getEffectiveRecipeConfig = (recipe: AutomationRecipeDef): RecipeCustomConfig =>
    resolveEffectiveRecipeConfig(recipe, recipeCustomMap[recipe.id], brandName);

  const updateSelectedConfig = (
    recipe: AutomationRecipeDef,
    patch: Partial<RecipeCustomConfig>
  ) => {
    const current = getEffectiveRecipeConfig(recipe);
    const updated: RecipeCustomConfig = { ...current, ...patch };
    persistRecipeCustomMap({ ...recipeCustomMap, [recipe.id]: updated });
  };

  const resetRecipeConfig = (recipe: AutomationRecipeDef) => {
    const nextMap = { ...recipeCustomMap };
    delete nextMap[recipe.id];
    persistRecipeCustomMap(nextMap);
    setRecipeFeedback({
      id: recipe.id,
      ok: true,
      msg: '기본 추천 샘플·시간 설정으로 복원했습니다.',
    });
  };

  const recipeMatches = useMemo(() => {
    const map: Record<string, CrmCustomer[]> = {};
    for (const r of AUTOMATION_RECIPES) {
      map[r.id] = nowMs > 0 ? matchAutomationRecipeCustomers(r.id, customers, nowMs) : [];
    }
    return map;
  }, [customers, nowMs]);

  const handleRunRecipeNow = async (recipe: AutomationRecipeDef) => {
    const matched = recipeMatches[recipe.id] || [];
    if (matched.length === 0) {
      setRecipeFeedback({
        id: recipe.id,
        ok: false,
        msg: '현재 조건에 해당하는 마케팅 수신 동의 고객이 없습니다.',
      });
      return;
    }

    const cfg = getEffectiveRecipeConfig(recipe);
    if (!cfg.message.trim()) {
      setRecipeFeedback({
        id: recipe.id,
        ok: false,
        msg: '발송할 자동 메시지 문구를 입력해 주세요.',
      });
      return;
    }

    setRunningRecipeId(recipe.id);
    setRecipeFeedback(null);
    try {
      const endpoint =
        cfg.channel === 'kakao'
          ? '/api/marketing/kakao'
          : cfg.channel === 'email'
          ? '/api/marketing/email'
          : '/api/crm/send-sms';

      const finalMsg =
        cfg.channel === 'email'
          ? cfg.message
          : formatAdvertisingCompliance(
              cfg.message.startsWith(`[${brandName}]`) ? cfg.message : `[${brandName}] ${cfg.message}`,
              brandName,
              true
            );

      const payload: Record<string, unknown> = {
        customerIds: matched.map((c) => c.id),
        segmentName: `[자동발송] ${recipe.title}`,
        templateName: recipe.title,
        message: finalMsg,
        couponCode: cfg.couponCode || undefined,
        channel: 'automation',
      };
      if (cfg.channel === 'email') {
        payload.subject = cfg.subject || `[${brandName}] #{name}님, ${recipe.title} 안내`;
      }

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setRecipeFeedback({
          id: recipe.id,
          ok: false,
          msg: data.error || '자동 발송 실행에 실패했습니다.',
        });
      } else {
        setRecipeFeedback({
          id: recipe.id,
          ok: true,
          msg: data.message,
        });
        await onExecuted();
      }
    } catch {
      setRecipeFeedback({
        id: recipe.id,
        ok: false,
        msg: '자동 발송 중 네트워크 오류가 발생했습니다.',
      });
    } finally {
      setRunningRecipeId(null);
    }
  };

  const selectedRecipe =
    AUTOMATION_RECIPES.find((r) => r.id === selectedRecipeId) || AUTOMATION_RECIPES[0];
  const selectedCfg = getEffectiveRecipeConfig(selectedRecipe);
  const selectedIsOn = Boolean(enabledRecipes[selectedRecipe.id]);
  const selectedMatched = recipeMatches[selectedRecipe.id] || [];
  const targetTotalPages = Math.max(
    1,
    Math.ceil(selectedMatched.length / TARGET_ITEMS_PER_PAGE)
  );
  const safeTargetListPage = Math.min(targetListPage, targetTotalPages);
  const paginatedTargetCustomers = selectedMatched.slice(
    (safeTargetListPage - 1) * TARGET_ITEMS_PER_PAGE,
    safeTargetListPage * TARGET_ITEMS_PER_PAGE
  );
  const selectedSamples = useMemo(
    () => getRecipeMessageTemplates(selectedRecipe, brandName),
    [selectedRecipe, brandName]
  );

  const sampleCustomerName = selectedMatched[0]?.name || customers[0]?.name || '김단골';
  const previewSubject = (selectedCfg.subject || '').replace(
    /#\{name\}|\{\{이름\}\}|#\{회원명\}/g,
    sampleCustomerName
  );
  const rawWithBrand = selectedCfg.message.startsWith(`[${brandName}]`)
    ? selectedCfg.message
    : `[${brandName}] ${selectedCfg.message}`;
  const previewBody = (
    selectedCfg.channel === 'email'
      ? rawWithBrand
      : formatAdvertisingCompliance(rawWithBrand, brandName, true)
  ).replace(/#\{name\}|\{\{이름\}\}|#\{회원명\}/g, sampleCustomerName);

  const triggerTimingVal =
    selectedCfg.triggerTiming || parseScheduleParts(selectedCfg.scheduleLabel).triggerTiming;
  const sendTimeVal = selectedCfg.sendTime || '10:00';

  return (
    <div className="space-y-6">
      {/* STEP 1. 자동 발송할 조건 선택 (기본 OFF, 사용자가 직접 ON 선택) */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-indigo-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                STEP 1
              </span>
              <h3 className="text-xs sm:text-sm font-black text-slate-900">
                자동 발송할 상황 선택 (원하는 항목만 ON 켜서 사용하세요)
              </h3>
            </div>
            <p className="text-[11px] text-slate-500">
              사용자가 꼭 필요한 상황만 골라 켤 수 있도록 기본은 모두 꺼져 있습니다. 카드를 누르면 아래에서 발송 수단과 샘플 문구를 고를 수 있습니다.
            </p>
          </div>
          <span className="rounded-full bg-indigo-50 border border-indigo-200 px-3 py-1 text-xs font-extrabold text-indigo-800 shrink-0">
            선택된 자동발송 {activeCount} / {AUTOMATION_RECIPES.length}개
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {AUTOMATION_RECIPES.map((recipe) => {
            const isSelected = selectedRecipe.id === recipe.id;
            const isOn = Boolean(enabledRecipes[recipe.id]);
            const isThisTargetOpen = isSelected && isTargetListOpen;
            const matchedCount = (recipeMatches[recipe.id] || []).length;
            const cfg = getEffectiveRecipeConfig(recipe);
            const chLabel =
              cfg.channel === 'kakao' ? '카톡' : cfg.channel === 'email' ? '이메일' : '문자';
            const catStyle = CATEGORY_STYLE_MAP[recipe.category];

            return (
              <div
                key={recipe.id}
                onClick={() => {
                  setSelectedRecipeId(recipe.id);
                  setTargetListPage(1);
                }}
                className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-all cursor-pointer ${
                  isSelected
                    ? 'border-indigo-600 bg-white ring-2 ring-indigo-600/20 shadow-sm'
                    : isOn
                    ? 'border-emerald-300 bg-emerald-50/30 hover:border-indigo-300'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-extrabold ${catStyle.badgeClass}`}
                    >
                      {recipe.categoryLabel}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleRecipe(recipe.id);
                      }}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-extrabold transition cursor-pointer ${
                        isOn
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                      }`}
                    >
                      {isOn && <Check className="w-3 h-3" />}
                      {isOn ? 'ON 사용중' : 'OFF 꺼짐'}
                    </button>
                  </div>

                  <div className="text-sm font-black text-slate-900">{recipe.title}</div>
                  <p className="text-xs text-slate-600 leading-relaxed">{recipe.triggerDesc}</p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t border-slate-100 text-[11px]">
                  <span className="font-bold text-slate-700">
                    수단: <strong className="text-indigo-700">{chLabel}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isThisTargetOpen) {
                        setIsTargetListOpen(false);
                      } else {
                        setSelectedRecipeId(recipe.id);
                        setTargetListPage(1);
                        setIsTargetListOpen(true);
                      }
                    }}
                    title="누가 이 자동발송 대상에 해당하는지 상세 명단을 펼쳐 확인합니다"
                    className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 font-extrabold transition cursor-pointer ${
                      isThisTargetOpen
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                        : 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-indigo-600 hover:text-white hover:border-indigo-600'
                    }`}
                  >
                    <span>대상 {matchedCount}명</span>
                    {isThisTargetOpen ? (
                      <ChevronUp className="w-3 h-3" />
                    ) : (
                      <ChevronDown className="w-3 h-3" />
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* 선택한 프리셋의 현재 대상자 상세 명단 드로어 */}
        {isTargetListOpen && (
          <div
            id="automation-target-drawer"
            className="rounded-2xl border border-indigo-200 bg-white p-4 sm:p-5 shadow-xs space-y-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div className="flex flex-wrap items-center gap-2">
                <Users className="w-4 h-4 text-indigo-600 shrink-0" />
                <h4 className="text-xs sm:text-sm font-black text-slate-900">
                  [{selectedRecipe.title}] 현재 해당 고객 ({selectedMatched.length}명)
                </h4>
                <span className="text-[11px] font-medium text-slate-500">
                  마케팅 수신 동의 고객 기준 · 고객명을 누르면 상세 정보를 확인/수정할 수 있습니다
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsTargetListOpen(false)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600 transition cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>명단 닫기</span>
              </button>
            </div>

            {selectedMatched.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 py-8 text-center text-xs font-semibold text-slate-500">
                현재 이 조건에 해당하는 마케팅 수신 동의 고객이 없습니다.
              </div>
            ) : (
              <>
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] font-extrabold text-slate-600">
                      <tr>
                        <th className="px-3.5 py-2.5">고객명</th>
                        <th className="px-3.5 py-2.5">연락처 / 이메일</th>
                        <th className="px-3.5 py-2.5">구매횟수 · 총 결제액</th>
                        <th className="px-3.5 py-2.5">도장 · 포인트</th>
                        <th className="px-3.5 py-2.5">조건 해당 사유</th>
                        {onSelectCustomer && (
                          <th className="px-3.5 py-2.5 text-right">상세</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {paginatedTargetCustomers.map((c) => {
                        const reasonText = describeAutomationMatchReason(
                          selectedRecipe.id,
                          c,
                          nowMs
                        );
                        return (
                          <tr
                            key={c.id}
                            className="hover:bg-indigo-50/40 transition-colors"
                          >
                            <td className="px-3.5 py-2.5 font-extrabold text-slate-900 whitespace-nowrap">
                              {onSelectCustomer ? (
                                <button
                                  type="button"
                                  onClick={() => onSelectCustomer(c)}
                                  className="hover:text-indigo-700 hover:underline cursor-pointer"
                                >
                                  {c.name}
                                </button>
                              ) : (
                                c.name
                              )}
                            </td>
                            <td className="px-3.5 py-2.5 text-slate-600 whitespace-nowrap">
                              <div className="font-semibold text-slate-800">
                                {c.phone || '-'}
                              </div>
                              {c.email && (
                                <div className="text-[10.5px] text-slate-400">{c.email}</div>
                              )}
                            </td>
                            <td className="px-3.5 py-2.5 whitespace-nowrap font-bold text-slate-800">
                              {c.purchase_count || 0}회 ·{' '}
                              <span className="text-indigo-700">
                                {Number(c.total_spent || 0).toLocaleString()}원
                              </span>
                            </td>
                            <td className="px-3.5 py-2.5 whitespace-nowrap font-bold text-slate-700">
                              도장 {c.stamps || 0}/10 ·{' '}
                              <span className="text-amber-700">
                                {(c.points || 0).toLocaleString()}P
                              </span>
                            </td>
                            <td className="px-3.5 py-2.5 whitespace-nowrap">
                              <span className="inline-flex items-center rounded-md bg-blue-50 border border-blue-200 px-2 py-0.5 text-[11px] font-bold text-blue-800">
                                {reasonText}
                              </span>
                            </td>
                            {onSelectCustomer && (
                              <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => onSelectCustomer(c)}
                                  className="rounded-lg border border-slate-200 bg-white hover:border-indigo-400 hover:text-indigo-700 px-2.5 py-1 text-[11px] font-bold text-slate-700 transition cursor-pointer"
                                >
                                  상세 보기
                                </button>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {selectedMatched.length > TARGET_ITEMS_PER_PAGE && (
                  <div className="flex items-center justify-between pt-1 text-xs">
                    <span className="text-[11px] font-semibold text-slate-500">
                      총 {selectedMatched.length}명 중{' '}
                      {(safeTargetListPage - 1) * TARGET_ITEMS_PER_PAGE + 1}~
                      {Math.min(
                        safeTargetListPage * TARGET_ITEMS_PER_PAGE,
                        selectedMatched.length
                      )}
                      명 표시
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={safeTargetListPage <= 1}
                        onClick={() => setTargetListPage((p) => Math.max(1, p - 1))}
                        className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        이전
                      </button>
                      <span className="px-2 font-extrabold text-slate-700">
                        {safeTargetListPage} / {targetTotalPages}
                      </span>
                      <button
                        type="button"
                        disabled={safeTargetListPage >= targetTotalPages}
                        onClick={() =>
                          setTargetListPage((p) => Math.min(targetTotalPages, p + 1))
                        }
                        className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                      >
                        다음
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* STEP 2. 선택한 자동발송 상세 설정 (이메일/문자/카톡 선택 + 자동메시지 샘플 + 미리보기) */}
      <div className="rounded-2xl border border-indigo-200 bg-white p-5 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="rounded-md bg-indigo-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
              STEP 2
            </span>
            <h3 className="text-sm font-black text-slate-900">{selectedRecipe.title}</h3>
            <span className="text-xs font-medium text-slate-500">
              — {selectedRecipe.triggerDesc}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => toggleRecipe(selectedRecipe.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition cursor-pointer ${
                selectedIsOn
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-slate-200 hover:bg-slate-300 text-slate-700'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {selectedIsOn ? '자동 발송 켜짐 (ON)' : '자동 발송 꺼짐 (클릭해 켜기)'}
            </button>
            <button
              type="button"
              onClick={() => resetRecipeConfig(selectedRecipe)}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3 py-2 text-xs font-bold text-slate-600 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              기본값 복원
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* 좌측 7컬럼: 수단 선택 -> 자동메시지 샘플/직접수정 -> 쿠폰 -> 시간 설정 */}
          <div className="xl:col-span-7 space-y-4">
            {/* 1. 발송 수단 선택 (카카오톡 / 문자메시지 / 이메일) */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-800">
                  ① 자동 발송 수단 선택 (카톡 · 문자 · 이메일 중 택1)
                </span>
                <span className="text-[11px] font-medium text-slate-500">
                  클릭 시 즉시 적용됩니다
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {CHANNEL_OPTIONS.map((opt) => {
                  const active = selectedCfg.channel === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        updateSelectedConfig(selectedRecipe, { channel: opt.id as AutomationChannel })
                      }
                      className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-extrabold transition cursor-pointer ${
                        active
                          ? opt.activeClass
                          : 'border-slate-200 bg-white text-slate-600 hover:border-indigo-300'
                      }`}
                    >
                      {opt.id === 'kakao' && <MessageCircle className="w-3.5 h-3.5" />}
                      {opt.id === 'sms' && <MessageSquare className="w-3.5 h-3.5" />}
                      {opt.id === 'email' && <Mail className="w-3.5 h-3.5" />}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. 자동메시지 샘플 선택 + 직접 수정 */}
            <div className="rounded-2xl border border-indigo-100 bg-indigo-50/30 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                  ② 자동 메시지 샘플 선택 · 직접 수정
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      updateSelectedConfig(selectedRecipe, {
                        message: `${selectedCfg.message}#{name}`,
                      })
                    }
                    className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                  >
                    + 고객 성함(#&#123;name&#125;)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateSelectedConfig(selectedRecipe, {
                        message: `[${brandName}] #{name}님, `,
                      })
                    }
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    새로 쓰기
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {selectedSamples.map((tpl) => {
                  const active = selectedCfg.message === tpl.body;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() =>
                        updateSelectedConfig(selectedRecipe, {
                          message: tpl.body,
                          subject: tpl.subject,
                        })
                      }
                      className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                        active
                          ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                          : 'border-slate-200 bg-white text-slate-800 hover:border-indigo-300'
                      }`}
                    >
                      {tpl.label}
                    </button>
                  );
                })}
              </div>

              {selectedCfg.channel === 'email' && (
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    자동 이메일 제목
                  </label>
                  <input
                    type="text"
                    value={selectedCfg.subject || ''}
                    onChange={(e) =>
                      updateSelectedConfig(selectedRecipe, { subject: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              )}

              <textarea
                rows={4}
                value={selectedCfg.message}
                onChange={(e) =>
                  updateSelectedConfig(selectedRecipe, { message: e.target.value })
                }
                placeholder="자동 발송될 문구를 자유롭게 수정해 주세요."
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-xs sm:text-sm leading-relaxed text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {/* 3. 연결 쿠폰 선택 */}
            <div className="rounded-2xl border border-purple-100 bg-purple-50/40 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-purple-950">
                  <Ticket className="w-3.5 h-3.5 text-purple-600" />
                  ③ 함께 보낼 시크릿 쿠폰 연결
                </span>
                {selectedCfg.couponCode && (
                  <button
                    type="button"
                    onClick={() =>
                      updateSelectedConfig(selectedRecipe, {
                        couponCode: '',
                        message: upsertCouponSnippetInText(selectedCfg.message, ''),
                      })
                    }
                    className="text-[11px] font-bold text-slate-500 hover:text-slate-900 underline cursor-pointer"
                  >
                    쿠폰 선택 해제
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {couponPresets.map((cp) => {
                  const active = selectedCfg.couponCode === cp.code;
                  return (
                    <button
                      key={cp.code}
                      type="button"
                      onClick={() => {
                        const nextCode = active ? '' : cp.code;
                        updateSelectedConfig(selectedRecipe, {
                          couponCode: nextCode,
                          message: upsertCouponSnippetInText(
                            selectedCfg.message,
                            nextCode,
                            cp.benefitText
                          ),
                        });
                      }}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                        active
                          ? 'bg-purple-600 text-white border-purple-600 shadow-xs'
                          : 'bg-white text-purple-800 border-purple-200 hover:bg-purple-100/70'
                      }`}
                    >
                      {active && <Check className="w-3 h-3" />}
                      <span>{cp.label}</span>
                      <code className="opacity-75 text-[10px]">[{cp.code}]</code>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4. 자동 발송 조건 주기 & 시각 설정 */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                <CalendarClock className="w-4 h-4 text-indigo-600" />
                ④ 자동 발송 시점 및 시각 설정
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    발송 조건 주기
                  </label>
                  <select
                    value={triggerTimingVal}
                    onChange={(e) => {
                      const nextTiming = e.target.value;
                      updateSelectedConfig(selectedRecipe, {
                        triggerTiming: nextTiming,
                        scheduleLabel: buildScheduleLabel(nextTiming, sendTimeVal),
                      });
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800"
                  >
                    {triggerTimingVal && !TRIGGER_TIMING_PRESETS.includes(triggerTimingVal) && (
                      <option value={triggerTimingVal}>{triggerTimingVal}</option>
                    )}
                    {TRIGGER_TIMING_PRESETS.map((preset) => (
                      <option key={preset} value={preset}>
                        {preset}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    발송 시각
                  </label>
                  <div className="flex items-center gap-1.5">
                    <select
                      value={TIME_PRESETS.some((p) => p.value === sendTimeVal) ? sendTimeVal : 'custom'}
                      onChange={(e) => {
                        if (e.target.value === 'custom') return;
                        const nextTime = e.target.value;
                        updateSelectedConfig(selectedRecipe, {
                          sendTime: nextTime,
                          scheduleLabel: buildScheduleLabel(triggerTimingVal, nextTime),
                        });
                      }}
                      className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold text-slate-800"
                    >
                      {TIME_PRESETS.map((p) => (
                        <option key={p.value} value={p.value}>
                          {p.label}
                        </option>
                      ))}
                      {!TIME_PRESETS.some((p) => p.value === sendTimeVal) && (
                        <option value="custom">{format24hToKoreanTime(sendTimeVal)}</option>
                      )}
                    </select>
                    <input
                      type="time"
                      value={sendTimeVal}
                      onChange={(e) => {
                        const nextTime = e.target.value || '10:00';
                        updateSelectedConfig(selectedRecipe, {
                          sendTime: nextTime,
                          scheduleLabel: buildScheduleLabel(triggerTimingVal, nextTime),
                        });
                      }}
                      className="w-[96px] shrink-0 rounded-xl border border-slate-300 bg-white px-2 py-2 text-xs font-bold text-slate-800"
                    />
                  </div>
                </div>
              </div>

              {isRestrictedNightTime(sendTimeVal) && selectedCfg.channel !== 'email' && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] font-bold text-amber-800">
                  🌙 오후 9시~오전 8시는 야간 광고 발송 제한 시간대입니다. 주간 시간을 권장합니다.
                </div>
              )}
            </div>
          </div>

          {/* 우측 5컬럼: 자동메시지 실시간 샘플 미리보기 + 현재 해당 손님 + 즉시 테스트 발송 */}
          <div className="xl:col-span-5 space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-slate-900 p-5 text-white shadow-xs space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-extrabold text-indigo-200">
                  자동 메시지 수신 샘플 미리보기
                </span>
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                  샘플: {sampleCustomerName}님
                </span>
              </div>

              {selectedCfg.channel === 'email' ? (
                <div className="rounded-2xl bg-white text-slate-900 p-4 space-y-2">
                  <div className="border-b border-gray-100 pb-2">
                    <div className="text-[11px] text-gray-400">From: {brandName}</div>
                    <div className="text-sm font-extrabold text-gray-900 mt-0.5">
                      {previewSubject}
                    </div>
                  </div>
                  <div className="text-xs leading-relaxed text-gray-700 whitespace-pre-wrap min-h-[120px]">
                    {previewBody}
                  </div>
                </div>
              ) : selectedCfg.channel === 'kakao' ? (
                <div className="rounded-2xl bg-[#BACEE0] p-4 text-slate-900">
                  <div className="text-center text-[11px] font-bold text-[#3C1E1E] mb-2">
                    {brandName} 카카오톡 채널
                  </div>
                  <div className="rounded-2xl bg-white overflow-hidden shadow-sm">
                    <div className="bg-[#FEE500] px-3.5 py-2 flex items-center justify-between text-[11px] font-extrabold text-[#3C1E1E]">
                      <span>자동 안내 도착</span>
                      <span className="text-[10px] bg-black/10 px-1.5 py-0.5 rounded">카톡·대체문자</span>
                    </div>
                    <div className="p-3.5 text-xs leading-relaxed text-gray-800 whitespace-pre-wrap min-h-[110px]">
                      {previewBody}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl bg-white/10 p-4 text-xs leading-relaxed text-slate-100 whitespace-pre-wrap min-h-[140px]">
                  {previewBody}
                </div>
              )}

              <div className="text-[11px] text-slate-300 flex items-center justify-between pt-1">
                <span>예정 시각: {selectedCfg.scheduleLabel}</span>
                <span className="font-bold text-emerald-300">
                  {selectedIsOn ? '● 자동발송 ON' : '○ 현재 OFF'}
                </span>
              </div>
            </div>

            {/* 해당 대상자 미리보기 + 즉시 발송 테스트 */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                  <Users className="w-4 h-4 text-indigo-600" />
                  현재 이 조건에 해당하는 손님 ({selectedMatched.length}명)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (isTargetListOpen) {
                      setIsTargetListOpen(false);
                    } else {
                      setTargetListPage(1);
                      setIsTargetListOpen(true);
                      setTimeout(() => {
                        document
                          .getElementById('automation-target-drawer')
                          ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                      }, 60);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-white hover:bg-indigo-50 px-2.5 py-1 text-[11px] font-extrabold text-indigo-700 transition cursor-pointer"
                >
                  <span>{isTargetListOpen ? '상세 명단 닫기' : '상세 명단 표로 보기'}</span>
                  {isTargetListOpen ? (
                    <ChevronDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronUp className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {selectedMatched.length === 0 ? (
                  <span className="text-xs text-slate-400">현재 조건에 해당하는 고객이 없습니다.</span>
                ) : (
                  <>
                    {selectedMatched.slice(0, 8).map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        title={describeAutomationMatchReason(selectedRecipe.id, c, nowMs)}
                        onClick={() => onSelectCustomer?.(c)}
                        className={`rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 ${
                          onSelectCustomer ? 'hover:border-indigo-400 hover:text-indigo-700 cursor-pointer' : ''
                        }`}
                      >
                        {c.name}
                      </button>
                    ))}
                    {selectedMatched.length > 8 && (
                      <span className="text-xs font-bold text-slate-500 py-1">
                        외 {selectedMatched.length - 8}명
                      </span>
                    )}
                  </>
                )}
              </div>

              {recipeFeedback && recipeFeedback.id === selectedRecipe.id && (
                <div
                  className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                    recipeFeedback.ok
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-700'
                  }`}
                >
                  {recipeFeedback.msg}
                </div>
              )}

              <button
                type="button"
                disabled={runningRecipeId === selectedRecipe.id || selectedMatched.length === 0}
                onClick={() => handleRunRecipeNow(selectedRecipe)}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 hover:bg-indigo-600 disabled:bg-gray-300 text-white py-3 text-xs sm:text-sm font-extrabold transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4" />
                {runningRecipeId === selectedRecipe.id
                  ? '발송 중...'
                  : selectedMatched.length > 0
                  ? `지금 대상자 ${selectedMatched.length}명에게 바로 테스트 발송`
                  : '현재 해당 대상 없음'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

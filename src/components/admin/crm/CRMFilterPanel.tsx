'use client';

import React from 'react';
import { Filter, RotateCcw, ShieldCheck, Tag } from 'lucide-react';
import { CrmPackVersion } from './crm-intelligence';

export type PurchaseExactMode = 'gte' | 'eq';
export type SmartTargetFilter = 'all' | 'replenish' | 'birthday' | 'stamp_near';

interface CRMFilterPanelProps {
  filterGender: Set<string>;
  setFilterGender: React.Dispatch<React.SetStateAction<Set<string>>>;
  filterAge: Set<string>;
  setFilterAge: React.Dispatch<React.SetStateAction<Set<string>>>;
  filterPurchase: Set<string>;
  setFilterPurchase: React.Dispatch<React.SetStateAction<Set<string>>>;
  customPurchaseN: number | null;
  setCustomPurchaseN: React.Dispatch<React.SetStateAction<number | null>>;
  customPurchaseMode: PurchaseExactMode;
  setCustomPurchaseMode: React.Dispatch<React.SetStateAction<PurchaseExactMode>>;
  filterSpent: Set<string>;
  setFilterSpent: React.Dispatch<React.SetStateAction<Set<string>>>;
  filterConsent: 'all' | 'consented' | 'unconsented';
  setFilterConsent: React.Dispatch<React.SetStateAction<'all' | 'consented' | 'unconsented'>>;
  filterVisit: 'all' | 'recent30' | 'churn60';
  setFilterVisit: React.Dispatch<React.SetStateAction<'all' | 'recent30' | 'churn60'>>;
  onFilterChanged: () => void;
  matchedCount: number;
  // v2.0 고도화 필터 Props (하위 호환성 위해 Optional)
  packVersion?: CrmPackVersion;
  filterSmartTarget?: SmartTargetFilter;
  setFilterSmartTarget?: React.Dispatch<React.SetStateAction<SmartTargetFilter>>;
  availableTags?: string[];
  filterTags?: Set<string>;
  setFilterTags?: React.Dispatch<React.SetStateAction<Set<string>>>;
  excludeRecentContacted?: boolean;
  setExcludeRecentContacted?: React.Dispatch<React.SetStateAction<boolean>>;
  extraActiveCount?: number;
  onResetAllExtra?: () => void;
}

export function CRMFilterPanel({
  filterGender,
  setFilterGender,
  filterAge,
  setFilterAge,
  filterPurchase,
  setFilterPurchase,
  customPurchaseN,
  setCustomPurchaseN,
  customPurchaseMode,
  setCustomPurchaseMode,
  filterSpent,
  setFilterSpent,
  filterConsent,
  setFilterConsent,
  filterVisit,
  setFilterVisit,
  onFilterChanged,
  matchedCount,
  packVersion = 'v2',
  filterSmartTarget = 'all',
  setFilterSmartTarget,
  availableTags = [],
  filterTags,
  setFilterTags,
  excludeRecentContacted = false,
  setExcludeRecentContacted,
  extraActiveCount = 0,
  onResetAllExtra,
}: CRMFilterPanelProps) {
  const isV2 = packVersion !== 'v1';
  const hasPurchaseFilter = filterPurchase.size > 0 || customPurchaseN !== null;
  const hasTagFilter = Boolean(filterTags && filterTags.size > 0);
  const activeFilterCount =
    (filterGender.size > 0 ? 1 : 0) +
    (filterAge.size > 0 ? 1 : 0) +
    (hasPurchaseFilter ? 1 : 0) +
    (filterSpent.size > 0 ? 1 : 0) +
    (filterConsent !== 'all' ? 1 : 0) +
    (filterVisit !== 'all' ? 1 : 0) +
    (isV2 && hasTagFilter ? 1 : 0) +
    (isV2 && excludeRecentContacted ? 1 : 0) +
    extraActiveCount;

  const toggleSetFilter = (
    setFn: React.Dispatch<React.SetStateAction<Set<string>>>,
    currentSet: Set<string>,
    val: string,
    extraReset?: () => void
  ) => {
    const next = new Set(currentSet);
    if (val === 'all') {
      next.clear();
      extraReset?.();
    } else {
      if (next.has(val)) next.delete(val);
      else next.add(val);
    }
    setFn(next);
    onFilterChanged();
  };

  const handleResetAll = () => {
    setFilterGender(new Set());
    setFilterAge(new Set());
    setFilterPurchase(new Set());
    setCustomPurchaseN(null);
    setCustomPurchaseMode('gte');
    setFilterSpent(new Set());
    setFilterConsent('all');
    setFilterVisit('all');
    setFilterSmartTarget?.('all');
    setFilterTags?.(new Set());
    setExcludeRecentContacted?.(false);
    onResetAllExtra?.();
    onFilterChanged();
  };

  return (
    <div className="mb-6">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-gray-500" />
          <h2 className="text-sm font-bold text-gray-700">
            {isV2 ? '고객 정밀 필터링' : '고객 필터링'}
          </h2>
          {activeFilterCount > 0 && (
            <span className="bg-blue-600 text-white text-xs font-bold px-2 py-0.5 rounded-full">
              {activeFilterCount}개 조건 적용중
            </span>
          )}
        </div>
        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={handleResetAll}
            className="inline-flex items-center gap-1 text-xs font-semibold text-gray-500 hover:text-gray-900"
          >
            <RotateCcw className="w-3.5 h-3.5" /> 필터 전체 초기화
          </button>
        )}
      </div>

      <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden flex flex-col">
        {/* 1. 성별 */}
        <div className="flex flex-col md:flex-row md:items-stretch border-b border-gray-100">
          <div className="w-full md:w-36 bg-gray-50 px-4 py-3 shrink-0 flex items-center border-b md:border-b-0 md:border-r border-gray-100">
            <span className="text-xs font-bold text-gray-600 tracking-wider">성별</span>
          </div>
          <div className="flex flex-wrap gap-2 p-3 items-center">
            <button
              type="button"
              onClick={() => toggleSetFilter(setFilterGender, filterGender, 'all')}
              className={`px-4 py-1.5 rounded-full text-xs md:text-sm font-medium border transition-colors ${
                filterGender.size === 0
                  ? 'bg-gray-800 text-white border-gray-800'
                  : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'
              }`}
            >
              전체
            </button>
            {(
              [
                ['male', '남자'],
                ['female', '여자'],
                ['unknown', '미입력'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => toggleSetFilter(setFilterGender, filterGender, val)}
                className={`px-4 py-1.5 rounded-full text-xs md:text-sm font-medium border transition-colors ${
                  filterGender.has(val)
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-gray-600 border-gray-200 hover:border-blue-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* 2. 연령별 */}
        <div className="flex flex-col md:flex-row md:items-stretch border-b border-gray-100">
          <div className="w-full md:w-36 bg-gray-50 px-4 py-3 shrink-0 flex items-center border-b md:border-b-0 md:border-r border-gray-100">
            <span className="text-xs font-bold text-gray-600 tracking-wider">연령별</span>
          </div>
          <div className="flex flex-wrap gap-2 p-3 items-center">
            <button
              type="button"
              onClick={() => toggleSetFilter(setFilterAge, filterAge, 'all')}
              className={`px-4 py-1.5 rounded-full text-xs md:text-sm font-medium border transition-colors ${
                filterAge.size === 0
                  ? 'bg-gray-800 text-white border-gray-800'
                  : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'
              }`}
            >
              전체
            </button>
            {(
              [
                ['20s_under', '20대 이하'],
                ['30s', '30대 (30~39세)'],
                ['40s', '40대 (40~49세)'],
                ['50s_plus', '50대 이상'],
                ['unknown', '연령 미입력'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => toggleSetFilter(setFilterAge, filterAge, val)}
                className={`px-4 py-1.5 rounded-full text-xs md:text-sm font-medium border transition-colors ${
                  filterAge.has(val)
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-gray-600 border-gray-200 hover:border-blue-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* 3. 회원구분 (비구매자 / 구매빈도 / N회구매자 직접 선택) */}
        <div className="flex flex-col md:flex-row md:items-stretch border-b border-gray-100">
          <div className="w-full md:w-36 bg-gray-50 px-4 py-3 shrink-0 flex items-center border-b md:border-b-0 md:border-r border-gray-100">
            <span className="text-xs font-bold text-gray-600 tracking-wider">회원구분</span>
          </div>
          <div className="flex flex-wrap gap-2 p-3 items-center">
            <button
              type="button"
              onClick={() =>
                toggleSetFilter(setFilterPurchase, filterPurchase, 'all', () =>
                  setCustomPurchaseN(null)
                )
              }
              className={`px-4 py-1.5 rounded-full text-xs md:text-sm font-medium border transition-colors ${
                !hasPurchaseFilter
                  ? 'bg-gray-800 text-white border-gray-800'
                  : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'
              }`}
            >
              전체
            </button>
            {(
              [
                ['0', '비구매자 (0회)'],
                ['1', '1회 구매자'],
                ['2to4', '2~4회 구매자'],
                ['over5', '5회 이상 단골'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => {
                  setCustomPurchaseN(null);
                  toggleSetFilter(setFilterPurchase, filterPurchase, val);
                }}
                className={`px-4 py-1.5 rounded-full text-xs md:text-sm font-medium border transition-colors ${
                  filterPurchase.has(val)
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-gray-600 border-gray-200 hover:border-blue-300'
                }`}
              >
                {label}
              </button>
            ))}

            {/* N회구매자 직접 선택 컨트롤 */}
            <div
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-colors md:ml-1 ${
                customPurchaseN !== null
                  ? 'border-blue-600 bg-blue-50 text-blue-700 font-bold shadow-sm'
                  : 'border-gray-200 bg-gray-50 text-gray-600'
              }`}
            >
              <span className="font-bold whitespace-nowrap">N회구매자 선택:</span>
              <select
                value={customPurchaseN === null ? '' : String(customPurchaseN)}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '') {
                    setCustomPurchaseN(null);
                  } else {
                    setFilterPurchase(new Set());
                    setCustomPurchaseN(Number(val));
                  }
                  onFilterChanged();
                }}
                className="bg-transparent font-bold outline-none cursor-pointer text-xs py-0.5"
              >
                <option value="">직접 선택</option>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                  <option key={n} value={n}>
                    {n}회 구매
                  </option>
                ))}
              </select>

              {customPurchaseN !== null && (
                <select
                  value={customPurchaseMode}
                  onChange={(e) => {
                    setCustomPurchaseMode(e.target.value as PurchaseExactMode);
                    onFilterChanged();
                  }}
                  className="bg-white border border-blue-200 rounded-full px-2 py-0.5 text-[11px] font-bold text-blue-700 outline-none cursor-pointer"
                >
                  <option value="gte">이상 ({customPurchaseN}회+)</option>
                  <option value="eq">정확히 {customPurchaseN}회만</option>
                </select>
              )}
            </div>
          </div>
        </div>

        {/* 4. 누적 결제금액 */}
        <div className="flex flex-col md:flex-row md:items-stretch border-b border-gray-100">
          <div className="w-full md:w-36 bg-gray-50 px-4 py-3 shrink-0 flex items-center border-b md:border-b-0 md:border-r border-gray-100">
            <span className="text-xs font-bold text-gray-600 tracking-wider">누적 결제금액</span>
          </div>
          <div className="flex flex-wrap gap-2 p-3 items-center">
            <button
              type="button"
              onClick={() => toggleSetFilter(setFilterSpent, filterSpent, 'all')}
              className={`px-4 py-1.5 rounded-full text-xs md:text-sm font-medium border transition-colors ${
                filterSpent.size === 0
                  ? 'bg-gray-800 text-white border-gray-800'
                  : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'
              }`}
            >
              전체
            </button>
            {(
              [
                ['zero', '0원 (미결제)'],
                ['under50k', '5만원 미만'],
                ['50k_to_100k', '5만~10만원'],
                ['over100k', '10만원 이상 (고액)'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => toggleSetFilter(setFilterSpent, filterSpent, val)}
                className={`px-4 py-1.5 rounded-full text-xs md:text-sm font-medium border transition-colors ${
                  filterSpent.has(val)
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-gray-600 border-gray-200 hover:border-blue-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* 5. 마케팅 수신동의 & 방문주기 */}
        <div className="flex flex-col md:flex-row md:items-stretch border-b border-gray-100">
          <div className="w-full md:w-36 bg-gray-50 px-4 py-3 shrink-0 flex items-center border-b md:border-b-0 md:border-r border-gray-100">
            <span className="text-xs font-bold text-gray-600 tracking-wider">수신동의 · 방문</span>
          </div>
          <div className="flex flex-wrap gap-2 p-3 items-center">
            {(
              [
                ['all', '수신동의 전체'],
                ['consented', '마케팅 동의'],
                ['unconsented', '수신 거부'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => {
                  setFilterConsent(val);
                  onFilterChanged();
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs md:text-sm font-medium border transition-colors ${
                  filterConsent === val
                    ? val === 'all'
                      ? 'bg-gray-800 text-white border-gray-800'
                      : 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-gray-600 border-gray-200 hover:border-blue-300'
                }`}
              >
                {label}
              </button>
            ))}

            <div className="hidden md:block h-5 w-px bg-gray-200 mx-1" />

            {(
              [
                ['all', '방문주기 전체'],
                ['recent30', '최근 30일 구매'],
                ['churn60', '60일 이상 미방문'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => {
                  setFilterVisit(val);
                  onFilterChanged();
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs md:text-sm font-medium border transition-colors ${
                  filterVisit === val
                    ? val === 'all'
                      ? 'bg-gray-800 text-white border-gray-800'
                      : 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-gray-600 border-gray-200 hover:border-blue-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* 6. 성향 #태그 (v2.0) */}
        {isV2 && setFilterTags && filterTags && availableTags.length > 0 && (
          <div className="flex flex-col md:flex-row md:items-stretch border-b border-gray-100">
            <div className="w-full md:w-36 bg-gray-50 px-4 py-3 shrink-0 flex items-center gap-1.5 border-b md:border-b-0 md:border-r border-gray-100">
              <Tag className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span className="text-xs font-bold text-gray-600 tracking-wider">
                관심 #태그
              </span>
            </div>
            <div className="flex flex-wrap gap-2 p-3 items-center">
              {availableTags.slice(0, 12).map((tag) => {
                const active = filterTags.has(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleSetFilter(setFilterTags, filterTags, tag)}
                    className={`px-3 py-1 rounded-full text-xs font-bold border transition-colors ${
                      active
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-emerald-50/60 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 7. 발송 피로도 방지 가드레일 바 (v2.0) */}
        {isV2 && setExcludeRecentContacted && (
          <div className="px-4 py-2.5 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={excludeRecentContacted}
                onChange={(e) => {
                  setExcludeRecentContacted(e.target.checked);
                  onFilterChanged();
                }}
                className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
              />
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                피로도 방지 가드레일: 최근 7일 이내 마케팅 메시지를 받은 고객 자동 제외
              </span>
            </label>
            <span className="text-[11px] text-slate-500">
              단골 고객에게 중복 문자가 날아가 수신 거부(이탈)하는 현상을 방지합니다.
            </span>
          </div>
        )}

        {/* 하단 적용 요약 바 */}
        {activeFilterCount > 0 && (
          <div className="px-5 py-3 border-t border-gray-100 bg-blue-50/40 flex items-center justify-between">
            <span className="text-sm text-gray-700">
              필터 적용 결과:{' '}
              <span className="font-extrabold text-blue-600">{matchedCount}명</span>의 고객이 조건에 해당합니다
            </span>
            <button
              type="button"
              onClick={handleResetAll}
              className="text-xs md:text-sm text-gray-500 hover:text-gray-900 underline font-semibold"
            >
              필터 전체 초기화
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

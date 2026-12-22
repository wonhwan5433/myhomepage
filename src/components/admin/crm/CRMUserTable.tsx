'use client';

import React, { useEffect, useState } from 'react';
import {
  CheckSquare,
  Square,
  Trash2,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  Pencil,
  Search,
  BarChart3,
  Gift,
  MessageCircle,
} from 'lucide-react';
import { CustomerProfile } from '@/types/store';
import {
  CrmCustomer,
  CrmPackVersion,
  CrmTabKey,
  analyzeCustomerLifecycle,
  getEffectiveTags,
  isBirthdayMonth,
  isRecentlyContacted,
} from './crm-intelligence';

const TAB_LABELS: Record<CrmTabKey, string> = {
  all: '전체 고객',
  non_buyer: '비구매 회원',
  buyer: '일반 구매고객',
  vip: 'VIP 단골',
  churn: '60일 이탈위기',
};

export type SortField = 'name' | 'gender' | 'age' | 'purchase_count' | 'total_spent';

const CURRENT_YEAR = new Date().getFullYear();
export const ITEMS_PER_PAGE = 10;

export function getCustomerAge(birthDate?: string | null): {
  age: number | null;
  birthYear: number | null;
} {
  if (!birthDate) return { age: null, birthYear: null };
  const yearNum = parseInt(birthDate.substring(0, 4), 10);
  if (isNaN(yearNum) || yearNum < 1900 || yearNum > CURRENT_YEAR) {
    return { age: null, birthYear: null };
  }
  return { age: CURRENT_YEAR - yearNum, birthYear: yearNum };
}

interface CRMUserTableProps {
  activeTab: CrmTabKey;
  sortedAndFilteredUsers: CustomerProfile[];
  paginatedUsers: CustomerProfile[];
  isLoading: boolean;

  selectedIds: Set<string>;
  setSelectedIds: React.Dispatch<React.SetStateAction<Set<string>>>;

  searchQuery: string;
  setSearchQuery: (q: string) => void;

  currentPage: number;
  setCurrentPage: React.Dispatch<React.SetStateAction<number>>;
  totalPages: number;

  sortCriteria: { field: SortField; order: 'asc' | 'desc' }[];
  setSortCriteria: React.Dispatch<
    React.SetStateAction<{ field: SortField; order: 'asc' | 'desc' }[]>
  >;
  handleSort: (field: SortField) => void;
  getSortState: (field: SortField) => { priority: number; order: 'asc' | 'desc' } | null;
  handleSelectAll: () => void;

  showDeleteConfirm: boolean;
  setShowDeleteConfirm: (show: boolean) => void;
  handleDeleteUsers: () => Promise<void>;

  onEditCustomer: (customer: CustomerProfile) => void;
  packVersion?: CrmPackVersion;
  onQuickStamp?: (customer: CustomerProfile) => Promise<void> | void;
  onQuickMessage?: (customer: CustomerProfile) => void;
  busyCustomerId?: string | null;
}

export function CRMUserTable({
  activeTab,
  sortedAndFilteredUsers,
  paginatedUsers,
  isLoading,
  selectedIds,
  setSelectedIds,
  searchQuery,
  setSearchQuery,
  currentPage,
  setCurrentPage,
  totalPages,
  sortCriteria,
  setSortCriteria,
  handleSort,
  getSortState,
  handleSelectAll,
  showDeleteConfirm,
  setShowDeleteConfirm,
  handleDeleteUsers,
  onEditCustomer,
  packVersion = 'v2',
  onQuickStamp,
  onQuickMessage,
  busyCustomerId,
}: CRMUserTableProps) {
  const isV2 = packVersion !== 'v1';
  const [nowMs, setNowMs] = useState<number>(0);

  useEffect(() => {
    setNowMs(Date.now());
  }, []);

  const nameSort = getSortState('name');
  const genderSort = getSortState('gender');
  const ageSort = getSortState('age');
  const purchaseSort = getSortState('purchase_count');
  const spentSort = getSortState('total_spent');

  const toggleSelect = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
      {/* 상단 툴바 */}
      <div className="px-6 py-4 border-b border-gray-100 flex flex-col md:flex-row justify-between md:items-center gap-4 bg-gray-50">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-bold text-gray-900 text-sm md:text-base">
            {TAB_LABELS[activeTab]} 명단
          </span>
          <span className="bg-gray-200 text-gray-700 py-0.5 px-2.5 rounded-full text-xs font-extrabold">
            {sortedAndFilteredUsers.length}명
          </span>

          {/* 검색창 */}
          <div className="relative w-64 sm:w-72">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              placeholder="이름, 연락처, 이메일, 메모 검색"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
                setSelectedIds(new Set());
              }}
              className="w-full pl-9 pr-4 py-2 bg-white border border-gray-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all placeholder:text-gray-400"
            />
          </div>

          {sortCriteria.length > 0 && (
            <button
              type="button"
              onClick={() => setSortCriteria([])}
              className="text-xs text-blue-600 hover:text-blue-700 hover:underline font-bold bg-blue-50/60 hover:bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-100 transition-colors"
            >
              정렬 초기화
            </button>
          )}
        </div>

        {/* 우측 선택 요약 & 삭제 액션 */}
        <div className="flex items-center gap-2">
          {selectedIds.size > 0 ? (
            !showDeleteConfirm ? (
              <>
                <span className="text-xs md:text-sm font-bold text-blue-600 bg-blue-50 px-3 py-1 rounded-full border border-blue-100">
                  {selectedIds.size}명 선택됨
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                  className="text-xs font-semibold text-gray-500 hover:text-gray-800 px-2 py-1"
                >
                  선택 해제
                </button>
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(true)}
                  className="flex items-center gap-1.5 text-xs font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 px-3 py-1.5 rounded-lg transition-colors border border-rose-100"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  선택 삭제
                </button>
              </>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-rose-600 mr-1">
                  선택한 {selectedIds.size}명을 삭제할까요?
                </span>
                <button
                  type="button"
                  onClick={() => handleDeleteUsers()}
                  className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg transition-colors shadow-sm"
                >
                  확인
                </button>
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(false)}
                  className="bg-gray-200 hover:bg-gray-300 text-gray-700 text-xs font-bold px-3 py-1.5 rounded-lg transition-colors"
                >
                  취소
                </button>
              </div>
            )
          ) : (
            <span className="text-xs text-gray-400">
              💡 위 조건·프리셋으로 손님을 고른 뒤 아래 발송창에서 바로 보내세요
            </span>
          )}
        </div>
      </div>

      {/* 본문 테이블 */}
      {isLoading ? (
        <div className="p-12 text-center text-gray-400 text-sm">고객 명단을 불러오는 중...</div>
      ) : (
        <div className="overflow-x-auto w-full">
          <table className="w-full min-w-[1050px] table-auto">
            <thead className="bg-gray-50 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider border-b border-gray-200">
              <tr>
                <th className="px-5 py-3.5 w-12 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={handleSelectAll}
                    className="text-gray-400 hover:text-blue-600 flex items-center justify-center"
                    title="현재 목록 전체 선택/해제"
                  >
                    {selectedIds.size === sortedAndFilteredUsers.length &&
                    sortedAndFilteredUsers.length > 0 ? (
                      <CheckSquare className="w-5 h-5 text-blue-600" />
                    ) : (
                      <Square className="w-5 h-5" />
                    )}
                  </button>
                </th>

                <th
                  className="px-4 py-3.5 whitespace-nowrap cursor-pointer select-none"
                  onClick={() => handleSort('name')}
                >
                  <div className="flex items-center gap-1 hover:text-gray-900 transition-colors">
                    <span>이름</span>
                    {nameSort ? (
                      <span className="flex items-center gap-0.5 text-blue-600">
                        {nameSort.order === 'asc' ? (
                          <ArrowUp className="w-3.5 h-3.5" />
                        ) : (
                          <ArrowDown className="w-3.5 h-3.5" />
                        )}
                        {sortCriteria.length > 1 && (
                          <span className="text-[10px] font-bold bg-blue-50 text-blue-600 border border-blue-200 px-1 rounded-full">
                            {nameSort.priority}
                          </span>
                        )}
                      </span>
                    ) : (
                      <ArrowUpDown className="w-3.5 h-3.5 text-gray-300" />
                    )}
                  </div>
                </th>

                <th className="px-4 py-3.5 whitespace-nowrap select-none">
                  <div className="flex items-center gap-2">
                    <span>성별 / 연령</span>
                    <div className="flex items-center gap-1 border-l border-gray-200 pl-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSort('gender');
                        }}
                        className={`flex items-center gap-0.5 text-[11px] px-1.5 py-0.5 rounded transition-colors ${
                          genderSort
                            ? 'bg-blue-50 text-blue-600 font-bold border border-blue-100'
                            : 'text-gray-400 hover:text-gray-600 hover:bg-gray-100'
                        }`}
                      >
                        <span>성별</span>
                        {genderSort ? (
                          genderSort.order === 'asc' ? (
                            <ArrowUp className="w-3 h-3" />
                          ) : (
                            <ArrowDown className="w-3 h-3" />
                          )
                        ) : (
                          <ArrowUpDown className="w-3 h-3 text-gray-300" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSort('age');
                        }}
                        className={`flex items-center gap-0.5 text-[11px] px-1.5 py-0.5 rounded transition-colors ${
                          ageSort
                            ? 'bg-blue-50 text-blue-600 font-bold border border-blue-100'
                            : 'text-gray-400 hover:text-gray-600 hover:bg-gray-100'
                        }`}
                      >
                        <span>연령</span>
                        {ageSort ? (
                          ageSort.order === 'asc' ? (
                            <ArrowUp className="w-3 h-3" />
                          ) : (
                            <ArrowDown className="w-3 h-3" />
                          )
                        ) : (
                          <ArrowUpDown className="w-3 h-3 text-gray-300" />
                        )}
                      </button>
                    </div>
                  </div>
                </th>

                <th className="px-4 py-3.5 whitespace-nowrap">연락처 / 이메일</th>

                <th
                  className="px-4 py-3.5 whitespace-nowrap cursor-pointer select-none"
                  onClick={() => handleSort('purchase_count')}
                >
                  <div className="flex items-center gap-1 hover:text-gray-900 transition-colors">
                    <span>회원구분 · 구매빈도</span>
                    {purchaseSort ? (
                      <span className="flex items-center gap-0.5 text-blue-600">
                        {purchaseSort.order === 'asc' ? (
                          <ArrowUp className="w-3.5 h-3.5" />
                        ) : (
                          <ArrowDown className="w-3.5 h-3.5" />
                        )}
                        {sortCriteria.length > 1 && (
                          <span className="text-[10px] font-bold bg-blue-50 text-blue-600 border border-blue-200 px-1 rounded-full">
                            {purchaseSort.priority}
                          </span>
                        )}
                      </span>
                    ) : (
                      <ArrowUpDown className="w-3.5 h-3.5 text-gray-300" />
                    )}
                  </div>
                </th>

                <th
                  className="px-4 py-3.5 whitespace-nowrap cursor-pointer select-none text-right"
                  onClick={() => handleSort('total_spent')}
                >
                  <div className="inline-flex items-center justify-end gap-1 hover:text-gray-900 transition-colors">
                    <span>총 결제액</span>
                    {spentSort ? (
                      <span className="flex items-center gap-0.5 text-blue-600">
                        {spentSort.order === 'asc' ? (
                          <ArrowUp className="w-3.5 h-3.5" />
                        ) : (
                          <ArrowDown className="w-3.5 h-3.5" />
                        )}
                      </span>
                    ) : (
                      <ArrowUpDown className="w-3.5 h-3.5 text-gray-300" />
                    )}
                  </div>
                </th>

                <th className="px-4 py-3.5 whitespace-nowrap">단골 메모 / 최근구매</th>
                <th className="px-4 py-3.5 whitespace-nowrap">가입일</th>
                <th className="px-4 py-3.5 whitespace-nowrap">마케팅 동의</th>
                {isV2 && (
                  <th className="px-4 py-3.5 whitespace-nowrap text-right">단골 빠른 액션</th>
                )}
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100 bg-white">
              {paginatedUsers.length === 0 ? (
                <tr>
                  <td colSpan={isV2 ? 10 : 9} className="py-14 text-center text-sm text-gray-400">
                    선택하신 필터 조건에 해당하는 고객이 없습니다.
                  </td>
                </tr>
              ) : (
                paginatedUsers.map((rawUser) => {
                  const user = rawUser as CrmCustomer;
                  const { age, birthYear } = getCustomerAge(user.birth_date);
                  const isVip = user.purchase_count >= 3 || user.total_spent >= 100000;
                  const isSelected = selectedIds.has(user.id);
                  const analysis = nowMs > 0 ? analyzeCustomerLifecycle(user, nowMs) : null;
                  const isBday = nowMs > 0 ? isBirthdayMonth(user.birth_date, nowMs) : false;
                  const recentlyContacted =
                    nowMs > 0 ? isRecentlyContacted(user, 7, nowMs) : false;
                  const tags = getEffectiveTags(user);
                  const stamps = user.stamps || 0;
                  const points = user.points || 0;

                  return (
                    <tr
                      key={user.id}
                      onClick={() => toggleSelect(user.id)}
                      className={`hover:bg-blue-50/40 transition-colors cursor-pointer ${
                        isSelected ? 'bg-blue-50/30' : ''
                      }`}
                    >
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        {isSelected ? (
                          <CheckSquare className="w-5 h-5 text-blue-600" />
                        ) : (
                          <Square className="w-5 h-5 text-gray-300" />
                        )}
                      </td>

                      {/* 이름 (클릭 시 360° 단골 차트 & 수정 모달) */}
                      <td className="px-4 py-3.5 font-semibold text-gray-900 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onEditCustomer(user);
                          }}
                          className="flex items-center gap-1.5 hover:text-blue-600 hover:underline group/name text-left"
                          title={
                            isV2
                              ? '클릭하여 360° 단골 차트 및 정보 수정 열기'
                              : '클릭하여 고객 정보 수정'
                          }
                        >
                          <span className="text-sm font-bold">{user.name || '미입력'}</span>
                          <Pencil className="w-3.5 h-3.5 opacity-0 group-hover/name:opacity-100 transition-opacity text-blue-500 shrink-0" />
                        </button>
                        {isV2 && (isBday || recentlyContacted) && (
                          <div className="flex flex-wrap items-center gap-1 mt-1">
                            {isBday && (
                              <span className="inline-flex items-center px-1.5 py-0.2 rounded bg-pink-50 text-pink-700 border border-pink-200 text-[10px] font-bold">
                                🎂 생일달
                              </span>
                            )}
                            {recentlyContacted && (
                              <span className="inline-flex items-center px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                                📩 최근발송
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      {/* 성별 / 연령 */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          {user.gender === 'male' ? (
                            <span className="text-xs font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded">
                              남
                            </span>
                          ) : user.gender === 'female' ? (
                            <span className="text-xs font-bold text-pink-600 bg-pink-50 px-2 py-0.5 rounded">
                              여
                            </span>
                          ) : (
                            <span className="text-xs text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded">
                              미입력
                            </span>
                          )}
                          <span className="text-sm text-gray-700">
                            {age !== null ? `${age}세` : '-'}
                            {birthYear && (
                              <span className="text-xs text-gray-400 ml-1">({birthYear})</span>
                            )}
                          </span>
                        </div>
                      </td>

                      {/* 연락처 / 이메일 */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="text-sm font-mono font-medium text-gray-900">
                          {user.phone || '-'}
                        </div>
                        <div className="text-xs text-gray-500">{user.email || '이메일 미등록'}</div>
                      </td>

                      {/* 회원구분 · 구매빈도 · 재구매 예측 */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          {user.purchase_count === 0 ? (
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-gray-100 text-gray-600">
                              비구매자
                            </span>
                          ) : isV2 && analysis?.rfmTier === 'champion' ? (
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-100 text-indigo-800">
                              🏆 찐단골
                            </span>
                          ) : isVip ? (
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
                              👑 VIP 단골
                            </span>
                          ) : (
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-sky-50 text-sky-700 border border-sky-100">
                              구매회원
                            </span>
                          )}
                          <span className="text-sm font-extrabold text-gray-800">
                            {user.purchase_count}회
                          </span>
                        </div>
                        {isV2 && analysis && user.purchase_count > 0 && (
                          <div className="mt-1">
                            {analysis.isReplenishDue ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-orange-50 text-orange-700 border border-orange-200 text-[10px] font-extrabold">
                                🔥 {analysis.nextExpectedLabel}
                              </span>
                            ) : analysis.rfmTier === 'churn' ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 text-[10px] font-bold">
                                ⚠️ {analysis.nextExpectedLabel}
                              </span>
                            ) : (
                              <span className="text-[11px] text-gray-400">
                                평균 {analysis.cycleDays}일 주기 · {analysis.nextExpectedLabel}
                              </span>
                            )}
                            {(() => {
                              const cycle = analysis.cycleDays ?? 0;
                              const elapsed = analysis.daysSinceLastOrder ?? 0;
                              const pct =
                                cycle > 0
                                  ? Math.min(100, Math.round((elapsed / cycle) * 100))
                                  : 0;
                              if (cycle <= 0) return null;
                              return (
                                <div
                                  className="mt-1.5 flex items-center gap-1.5"
                                  title={`소비 주기 진행률 ${pct}% (${elapsed}/${cycle}일)`}
                                >
                                  <div className="w-24 h-1.5 rounded-full bg-gray-100 overflow-hidden">
                                    <div
                                      className={`h-full rounded-full ${
                                        pct >= 90
                                          ? 'bg-orange-500'
                                          : analysis.rfmTier === 'churn'
                                            ? 'bg-rose-400'
                                            : 'bg-indigo-500'
                                      }`}
                                      style={{ width: `${Math.max(8, pct)}%` }}
                                    />
                                  </div>
                                  <span className="text-[10px] font-bold text-gray-400">
                                    {pct}%
                                  </span>
                                </div>
                              );
                            })()}
                          </div>
                        )}
                      </td>

                      {/* 총 결제액 */}
                      <td className="px-4 py-3.5 whitespace-nowrap text-right">
                        <div className="text-sm font-extrabold text-gray-900">
                          {Number(user.total_spent || 0).toLocaleString()}원
                        </div>
                        {isV2 && (
                          <>
                            {(stamps > 0 || points > 0) && (
                              <div className="text-[11px] text-amber-700 font-semibold mt-0.5">
                                ☕ {stamps}/10 · {points.toLocaleString()}P
                              </div>
                            )}
                            <div
                              className="flex items-center justify-end gap-0.5 mt-1"
                              title={`스탬프 ${stamps}/10`}
                            >
                              {Array.from({ length: 10 }).map((_, idx) => (
                                <span
                                  key={idx}
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    idx < stamps ? 'bg-amber-500' : 'bg-gray-200'
                                  }`}
                                />
                              ))}
                            </div>
                          </>
                        )}
                      </td>

                      {/* 단골 메모 / 성향 태그 / 최근구매 */}
                      <td className="px-4 py-3.5 max-w-[260px]">
                        <div className="text-xs text-gray-700 truncate" title={user.memo}>
                          {user.memo || '-'}
                        </div>
                        {isV2 && tags.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {tags.slice(0, 3).map((t) => (
                              <span
                                key={t}
                                className="px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-700 border border-emerald-100 text-[10px] font-bold"
                              >
                                {t}
                              </span>
                            ))}
                          </div>
                        )}
                        <div className="text-[11px] text-gray-400 mt-0.5">
                          최근구매:{' '}
                          {user.last_order_at ? user.last_order_at.slice(0, 10) : '구매이력 없음'}
                        </div>
                      </td>

                      {/* 가입일 */}
                      <td className="px-4 py-3.5 text-xs text-gray-500 whitespace-nowrap">
                        {user.created_at ? user.created_at.slice(0, 10) : '-'}
                      </td>

                      {/* 마케팅 동의 */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {user.marketing_consent ? (
                          <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-100">
                            동의함
                          </span>
                        ) : (
                          <span className="text-xs font-semibold text-gray-500 bg-gray-100 px-2.5 py-1 rounded-md">
                            거부
                          </span>
                        )}
                      </td>

                      {/* 단골 빠른 액션 (v2.0) */}
                      {isV2 && (
                        <td
                          className="px-4 py-3.5 whitespace-nowrap text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => onEditCustomer(user)}
                              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 px-2 py-1 text-[11px] font-bold transition-colors cursor-pointer"
                              title="360° 단골 차트 · 스탬프 · 수정"
                            >
                              <BarChart3 className="w-3 h-3" />
                              차트
                            </button>
                            {onQuickStamp && (
                              <button
                                type="button"
                                disabled={busyCustomerId === user.id}
                                onClick={() => onQuickStamp(user)}
                                className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 disabled:opacity-50 text-amber-800 px-2 py-1 text-[11px] font-extrabold transition-colors cursor-pointer"
                                title="이 단골에게 스페셜 포인트 즉시 지급"
                              >
                                <Gift className="w-3 h-3" />
                                포인트지급
                              </button>
                            )}
                            {onQuickMessage && (
                              <button
                                type="button"
                                onClick={() => onQuickMessage(user)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-900 hover:bg-slate-800 text-white px-2 py-1 text-[11px] font-bold transition-colors cursor-pointer"
                                title="1:1 맞춤 메시지 발송"
                              >
                                <MessageCircle className="w-3 h-3 text-amber-300" />
                                1:1발송
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* 페이지네이션 */}
      {totalPages > 1 && (
        <div className="flex flex-col sm:flex-row justify-between items-center gap-3 px-6 py-4 bg-gray-50 border-t border-gray-100">
          <span className="text-xs md:text-sm text-gray-500 font-medium">
            전체 <span className="font-bold text-gray-900">{sortedAndFilteredUsers.length}</span>명
            중{' '}
            <span className="font-bold text-gray-900">
              {(Math.min(currentPage, totalPages) - 1) * ITEMS_PER_PAGE + 1}
            </span>
            -
            <span className="font-bold text-gray-900">
              {Math.min(Math.min(currentPage, totalPages) * ITEMS_PER_PAGE, sortedAndFilteredUsers.length)}
            </span>
            명 표시
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={Math.min(currentPage, totalPages) === 1}
              onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
              className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-gray-600 text-xs md:text-sm font-medium hover:bg-gray-50 disabled:opacity-50 cursor-pointer"
            >
              이전
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
              <button
                key={page}
                type="button"
                onClick={() => setCurrentPage(page)}
                className={`w-8 h-8 rounded-lg text-xs md:text-sm font-semibold flex items-center justify-center transition-all cursor-pointer ${
                  Math.min(currentPage, totalPages) === page
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                {page}
              </button>
            ))}
            <button
              type="button"
              disabled={Math.min(currentPage, totalPages) === totalPages}
              onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
              className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-gray-600 text-xs md:text-sm font-medium hover:bg-gray-50 disabled:opacity-50 cursor-pointer"
            >
              다음
            </button>
          </div>
        </div>
      )}
    </div>
  );
}


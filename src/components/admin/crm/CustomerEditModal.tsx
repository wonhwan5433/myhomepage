'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  UserCheck,
  BarChart3,
  Gift,
  Pencil,
  Tag,
  Plus,
  Coffee,
  Coins,
  Ticket,
  ShoppingBag,
  MessageSquare,
  KeyRound,
  Sparkles,
  Mail,
  Copy,
  Check,
} from 'lucide-react';
import { CustomerProfile, OrderRecord } from '@/types/store';
import {
  CrmCustomer,
  CrmLogItem,
  CrmPackVersion,
  SECRET_COUPON_PRESETS,
  analyzeCustomerLifecycle,
  getEffectiveTags,
} from './crm-intelligence';

interface CustomerEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingCustomer: CustomerProfile | null; // null 이면 신규 추가 모드
  onSaved: () => Promise<void> | void;
  // v2.0 360도 단골 차트용 확장 Props (Optional)
  packVersion?: CrmPackVersion;
  orders?: OrderRecord[];
  crmLogs?: CrmLogItem[];
}

type ModalTab = 'chart' | 'rewards' | 'info';

const PRESET_TAGS = [
  '#고소한원두',
  '#콜드브루',
  '#선물세트',
  '#디카페인',
  '#대량구매',
  '#VIP케어',
  '#문앞배송',
  '#생일케어',
];

export function CustomerEditModal({
  isOpen,
  onClose,
  editingCustomer,
  onSaved,
  packVersion = 'v2',
  orders = [],
  crmLogs = [],
}: CustomerEditModalProps) {
  const isV2 = packVersion !== 'v1';
  const [activeTab, setActiveTab] = useState<ModalTab>('chart');
  const [nowMs, setNowMs] = useState<number>(0);

  // 기본 정보 상태
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [gender, setGender] = useState<'male' | 'female' | ''>('');
  const [birthDate, setBirthDate] = useState('');
  const [purchaseCount, setPurchaseCount] = useState(0);
  const [totalSpent, setTotalSpent] = useState(0);
  const [avgCycleDays, setAvgCycleDays] = useState<string>('');
  const [marketingConsent, setMarketingConsent] = useState(true);
  const [memo, setMemo] = useState('');

  // v2.0 태그 · 스탬프 · 포인트 · 쿠폰 상태
  const [tags, setTags] = useState<string[]>([]);
  const [newTagInput, setNewTagInput] = useState('');
  const [stamps, setStamps] = useState(0);
  const [points, setPoints] = useState(0);
  const [coupons, setCoupons] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  // 360° 차트 내 스페셜 포인트 즉시 지급 위젯 상태
  const [quickGrantPoints, setQuickGrantPoints] = useState<number>(1000);
  const [quickGrantReason, setQuickGrantReason] = useState<string>(
    'VIP 단골 감사 스페셜 포인트'
  );
  const [grantingNow, setGrantingNow] = useState<boolean>(false);
  const [grantFeedback, setGrantFeedback] = useState<string | null>(null);

  // 단골 비밀번호 재설정 (관리자 리셋) 상태
  const [resetPwdInput, setResetPwdInput] = useState('');
  const [resetPwdBusy, setResetPwdBusy] = useState(false);
  const [resetPwdError, setResetPwdError] = useState<string | null>(null);
  const [resetPwdResult, setResetPwdResult] = useState<{
    mode: 'direct' | 'email';
    value: string;
    message: string;
  } | null>(null);
  const [copiedResetValue, setCopiedResetValue] = useState(false);
  const [hasPasswordFlag, setHasPasswordFlag] = useState(false);

  useEffect(() => {
    setNowMs(Date.now());
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    if (editingCustomer) {
      const ext = editingCustomer as CrmCustomer;
      setActiveTab(isV2 ? 'chart' : 'info');
      setName(ext.name || '');
      setPhone(ext.phone || '');
      setEmail(ext.email || '');
      setGender(ext.gender === 'male' || ext.gender === 'female' ? ext.gender : '');
      setBirthDate(ext.birth_date || '');
      setPurchaseCount(ext.purchase_count || 0);
      setTotalSpent(Number(ext.total_spent || 0));
      setAvgCycleDays(
        typeof ext.avg_cycle_days === 'number' && ext.avg_cycle_days > 0
          ? String(ext.avg_cycle_days)
          : ''
      );
      setMarketingConsent(Boolean(ext.marketing_consent));
      setMemo(ext.memo || '');
      setTags(getEffectiveTags(ext));
      setStamps(ext.stamps || 0);
      setPoints(ext.points || 0);
      setCoupons(Array.isArray(ext.coupons) ? ext.coupons : []);
      setHasPasswordFlag(Boolean(ext.has_password || ext.user_id));
    } else {
      setActiveTab('info');
      setName('');
      setPhone('');
      setEmail('');
      setGender('');
      setBirthDate('');
      setPurchaseCount(0);
      setTotalSpent(0);
      setAvgCycleDays('');
      setMarketingConsent(true);
      setMemo('');
      setTags([]);
      setStamps(0);
      setPoints(0);
      setCoupons([]);
      setHasPasswordFlag(false);
    }
    setNewTagInput('');
    setGrantFeedback(null);
    setResetPwdInput('');
    setResetPwdError(null);
    setResetPwdResult(null);
    setCopiedResetValue(false);
  }, [isOpen, editingCustomer, isV2]);

  const analysis = useMemo(() => {
    if (!editingCustomer || nowMs === 0) return null;
    return analyzeCustomerLifecycle(
      {
        ...(editingCustomer as CrmCustomer),
        purchase_count: purchaseCount,
        total_spent: totalSpent,
        avg_cycle_days: avgCycleDays ? Number(avgCycleDays) : null,
      },
      nowMs
    );
  }, [editingCustomer, nowMs, purchaseCount, totalSpent, avgCycleDays]);

  const customerOrders = useMemo(() => {
    if (!editingCustomer) return [];
    const cleanPhone = (editingCustomer.phone || '').replace(/[^0-9]/g, '');
    return orders.filter(
      (o) =>
        o.customer_id === editingCustomer.id ||
        (cleanPhone && (o.customer_phone || '').replace(/[^0-9]/g, '') === cleanPhone)
    );
  }, [editingCustomer, orders]);

  const customerRelatedLogs = useMemo(() => {
    if (!editingCustomer) return crmLogs.slice(0, 5);
    const targetName = editingCustomer.name || '';
    const personal = crmLogs.filter(
      (l) =>
        targetName &&
        ((l.segment_name || '').includes(targetName) || (l.message || '').includes(targetName))
    );
    const general = crmLogs.filter((l) => !personal.includes(l));
    return [...personal, ...general].slice(0, 5);
  }, [editingCustomer, crmLogs]);

  if (!isOpen) return null;

  const handleInstantSpecialGrant = async () => {
    if (!editingCustomer || quickGrantPoints <= 0) return;
    setGrantingNow(true);
    setGrantFeedback(null);
    const nextPoints = points + quickGrantPoints;
    const reasonText = quickGrantReason.trim() || 'VIP 단골 감사 스페셜 포인트';
    const nextMemo = memo
      ? `${memo} | [🎁 +${quickGrantPoints.toLocaleString()}P: ${reasonText}]`
      : `[🎁 +${quickGrantPoints.toLocaleString()}P: ${reasonText}]`;

    try {
      const res = await fetch('/api/customers', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingCustomer.id,
          points: nextPoints,
          memo: nextMemo,
          grantLog: {
            pointsDelta: quickGrantPoints,
            stampsDelta: 0,
            reason: reasonText,
            notifyChannel: 'kakao',
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setGrantFeedback(`오류: ${data.error || '지급 처리에 실패했습니다.'}`);
      } else {
        setPoints(nextPoints);
        setMemo(nextMemo);
        setGrantFeedback(
          `🎁 ${editingCustomer.name}님께 +${quickGrantPoints.toLocaleString()}P 즉시 지급 및 아래쪽 DB 연동 완료! (보유 ${nextPoints.toLocaleString()}P)`
        );
        await onSaved();
      }
    } catch {
      setGrantFeedback('네트워크 오류로 스페셜 포인트를 지급하지 못했습니다.');
    } finally {
      setGrantingNow(false);
    }
  };

  const handleGenerateCustomerTempPwd = () => {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    const digits = 1000 + (arr[0] % 9000);
    setResetPwdInput(`Store${digits}!`);
    setResetPwdError(null);
  };

  const handleCopyCustomerResetValue = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedResetValue(true);
      setTimeout(() => setCopiedResetValue(false), 2000);
    } catch {
      alert('클립보드 복사에 실패했습니다. 직접 선택해 복사해 주세요.');
    }
  };

  const handleAdminCustomerPasswordReset = async (mode: 'direct' | 'email') => {
    if (!editingCustomer) return;
    setResetPwdError(null);
    setResetPwdResult(null);
    setResetPwdBusy(true);
    try {
      const payload =
        mode === 'direct'
          ? {
              action: 'admin-reset-customer-password',
              customerId: editingCustomer.id,
              mode: 'direct',
              ...(resetPwdInput.trim() ? { newPassword: resetPwdInput.trim() } : {}),
            }
          : {
              action: 'admin-reset-customer-password',
              customerId: editingCustomer.id,
              mode: 'email',
            };

      const res = await fetch('/api/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setResetPwdError(data.error || '단골 비밀번호 재설정에 실패했습니다.');
        return;
      }

      if (mode === 'direct' && data.temporaryPassword) {
        setHasPasswordFlag(true);
        setResetPwdInput(data.temporaryPassword);
        setResetPwdResult({
          mode: 'direct',
          value: data.temporaryPassword,
          message: data.message || '단골 비밀번호가 즉시 변경되었습니다.',
        });
        try {
          await navigator.clipboard.writeText(data.temporaryPassword);
          setCopiedResetValue(true);
          setTimeout(() => setCopiedResetValue(false), 2000);
        } catch {}
        await onSaved();
      } else if (mode === 'email' && data.resetUrl) {
        setResetPwdResult({
          mode: 'email',
          value: data.resetUrl,
          message: data.message || '재설정 링크가 생성되었습니다.',
        });
        await onSaved();
      }
    } catch {
      setResetPwdError('서버 통신 중 오류가 발생했습니다.');
    } finally {
      setResetPwdBusy(false);
    }
  };

  const renderCustomerPasswordResetCard = () => {
    if (!editingCustomer) return null;
    return (
      <div className="rounded-2xl border border-amber-200/80 bg-amber-50/50 p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-xs font-extrabold text-amber-950 flex items-center gap-1.5">
            <KeyRound className="w-4 h-4 text-amber-600" />
            단골 비밀번호 재설정 (관리자 리셋)
          </span>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
              hasPasswordFlag
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                : 'bg-white border-amber-200 text-amber-700'
            }`}
          >
            {hasPasswordFlag ? '정식 비밀번호 설정됨' : '미설정 (임시비번 발급 가능)'}
          </span>
        </div>

        <p className="text-[11px] text-amber-800/85">
          영문·숫자·특수문자 포함 8자 이상 (입력칸을 비워두면 임시 비밀번호가 자동 생성됩니다)
        </p>

        <div className="space-y-2">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={resetPwdInput}
              onChange={(e) => setResetPwdInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleAdminCustomerPasswordReset('direct');
                }
              }}
              placeholder="새 비밀번호 직접 입력 (비워두면 자동생성)"
              className="flex-1 min-w-0 px-3 py-2 border border-amber-200 bg-white rounded-xl text-xs font-mono text-gray-900 focus:outline-none focus:ring-2 focus:ring-amber-400/30"
            />
            <button
              type="button"
              disabled={resetPwdBusy}
              onClick={handleGenerateCustomerTempPwd}
              className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl border border-amber-300 bg-white text-xs font-semibold text-amber-800 hover:bg-amber-100/70 disabled:opacity-50 shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              임시비번 자동생성
            </button>
            <button
              type="button"
              disabled={resetPwdBusy}
              onClick={() => handleAdminCustomerPasswordReset('direct')}
              className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-xs font-bold text-white disabled:opacity-50 shrink-0 transition-colors cursor-pointer"
            >
              비밀번호 즉시 변경
            </button>
          </div>
          <div className="flex items-center justify-between gap-2 flex-wrap pt-0.5">
            <span className="text-[11px] text-amber-800/80">
              단골 본인이 메일이나 링크로 직접 변경하도록 안내하려면:
            </span>
            <button
              type="button"
              disabled={resetPwdBusy}
              onClick={() => handleAdminCustomerPasswordReset('email')}
              className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-xs font-bold text-blue-700 disabled:opacity-50 shrink-0 transition-colors cursor-pointer"
            >
              <Mail className="w-3.5 h-3.5" />
              재설정 메일 발송 / 링크 복사
            </button>
          </div>
        </div>

        {resetPwdError && (
          <div className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
            {resetPwdError}
          </div>
        )}

        {resetPwdResult && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2.5 flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-emerald-800">{resetPwdResult.message}</p>
              <p
                className="text-xs font-mono text-emerald-900 mt-0.5 truncate"
                title={resetPwdResult.value}
              >
                {resetPwdResult.mode === 'direct' ? '설정된 비밀번호: ' : '재설정 링크: '}
                <strong>{resetPwdResult.value}</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleCopyCustomerResetValue(resetPwdResult.value)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-emerald-300 text-xs font-bold text-emerald-700 hover:bg-emerald-100 shrink-0 cursor-pointer"
            >
              {copiedResetValue ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedResetValue ? '복사됨' : '복사'}
            </button>
          </div>
        )}
      </div>
    );
  };

  const addTag = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    const formatted = clean.startsWith('#') ? clean : `#${clean}`;
    if (!tags.includes(formatted)) {
      setTags((prev) => [...prev, formatted]);
    }
    setNewTagInput('');
  };

  const toggleTag = (tag: string) => {
    setTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const toggleCoupon = (code: string) => {
    setCoupons((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const handleCompleteStampCard = () => {
    if (stamps < 10) return;
    setStamps((s) => Math.max(0, s - 10));
    setPoints((p) => p + 3000);
    if (!coupons.includes('SECRET3000')) {
      setCoupons((prev) => [...prev, 'SECRET3000']);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) {
      setActiveTab('info');
      alert('고객 성함과 휴대폰 번호를 입력해 주세요.');
      return;
    }

    setSaving(true);
    try {
      const url = '/api/customers';
      const method = editingCustomer ? 'PATCH' : 'POST';
      const parsedCycle = avgCycleDays.trim() ? Number(avgCycleDays) : null;
      const payload = {
        ...(editingCustomer ? { id: editingCustomer.id } : {}),
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        gender,
        birth_date: birthDate || null,
        purchase_count: Number(purchaseCount || 0),
        total_spent: Number(totalSpent || 0),
        avg_cycle_days: parsedCycle && parsedCycle > 0 ? parsedCycle : null,
        marketing_consent: marketingConsent,
        memo: memo || (editingCustomer ? '' : '직접 등록 단골'),
        tags,
        points: Math.max(0, Number(points || 0)),
        stamps: Math.max(0, Number(stamps || 0)),
        coupons,
      };

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        await onSaved();
        onClose();
      } else {
        const err = await res.json();
        alert(err.error || '저장에 실패했습니다.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <form
        onSubmit={handleSubmit}
        className="relative w-full max-w-2xl rounded-3xl bg-white shadow-2xl max-h-[92vh] flex flex-col overflow-hidden"
      >
        {/* 상단 헤더 */}
        <div className="px-7 pt-6 pb-4 border-b border-gray-100 bg-gradient-to-r from-slate-50 to-white shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="absolute right-4 top-4 rounded-full p-2 text-gray-400 hover:bg-gray-100"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="flex items-center gap-3 mb-1">
            <div className="p-2.5 rounded-xl bg-blue-600 text-white shadow-xs">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-extrabold text-gray-900">
                  {editingCustomer
                    ? isV2
                      ? `${editingCustomer.name} 단골 360° 차트`
                      : '고객 정보 수정'
                    : isV2
                      ? '신규 단골 고객 등록'
                      : '신규 고객 직접 추가'}
                </h3>
                {isV2 && analysis && (
                  <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[11px] font-extrabold text-indigo-700">
                    {analysis.rfmLabel} · 충성도 {analysis.rfmScore}점
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                {editingCustomer
                  ? isV2
                    ? `${phone} · 구매 이력, 예상 재구매일, #성향태그, 스탬프/포인트를 한곳에서 관리합니다.`
                    : `${phone} · 고객 연락처, 구매 이력, 마케팅 수신동의 여부를 수정합니다.`
                  : '성별·생년월일·태그를 입력해 두시면 정밀 필터링과 타겟 발송에 즉시 활용됩니다.'}
              </p>
            </div>
          </div>

          {/* 3개 탭 (v2 수정 모드일 때 표시) */}
          {isV2 && editingCustomer && (
            <div className="flex items-center gap-2 mt-4">
              {(
                [
                  ['chart', '360° 단골 차트', BarChart3],
                  ['rewards', '스탬프 · 포인트 · 쿠폰', Gift],
                  ['info', '기본 정보 수정', Pencil],
                ] as const
              ).map(([key, label, Icon]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTab(key)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
                    activeTab === key
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 스크롤 본문 */}
        <div className="p-7 overflow-y-auto flex-1 space-y-5">
          {/* 탭 1: 360도 단골 차트 */}
          {activeTab === 'chart' && editingCustomer && (
            <div className="space-y-5">
              {/* 개인 4대 핵심 KPI */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-2xl border border-gray-200 bg-gray-50/60 p-3.5">
                  <div className="text-[11px] font-bold text-gray-500">평균 객단가 (AOV)</div>
                  <div className="text-base font-extrabold text-gray-900 mt-1">
                    {analysis ? `${analysis.aov.toLocaleString()}원` : '-'}
                  </div>
                </div>
                <div className="rounded-2xl border border-gray-200 bg-gray-50/60 p-3.5">
                  <div className="text-[11px] font-bold text-gray-500">개인 평균 주기</div>
                  <div className="text-base font-extrabold text-indigo-700 mt-1">
                    {analysis?.cycleDays ? `${analysis.cycleDays}일마다` : '집계 중'}
                  </div>
                </div>
                <div className="rounded-2xl border border-gray-200 bg-gray-50/60 p-3.5">
                  <div className="text-[11px] font-bold text-gray-500">다음 재구매 예측</div>
                  <div className="text-sm font-extrabold text-orange-600 mt-1">
                    {analysis?.nextExpectedLabel || '-'}
                  </div>
                </div>
                <div className="rounded-2xl border border-gray-200 bg-gray-50/60 p-3.5">
                  <div className="text-[11px] font-bold text-gray-500">예상 연간 가치 (LTV)</div>
                  <div className="text-base font-extrabold text-emerald-700 mt-1">
                    {analysis && analysis.estimatedAnnualLtv > 0
                      ? `${analysis.estimatedAnnualLtv.toLocaleString()}원`
                      : '신규 집계'}
                  </div>
                </div>
              </div>

              {/* 🎁 이 단골에게 스페셜 포인트 즉시 지급 (아래 DB 실시간 연동) */}
              <div className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50/80 via-orange-50/40 to-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-950">
                    <Gift className="w-4 h-4 text-amber-600" />
                    <span>이 단골에게 스페셜 포인트 즉시 지급 (DB 실시간 연동)</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs font-extrabold">
                    <span className="rounded-full bg-white border border-amber-200 px-2.5 py-0.5 text-amber-800">
                      현재 보유: {points.toLocaleString()}P
                    </span>
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-900">
                      ☕ {stamps}/10개
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {[500, 1000, 3000, 5000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setQuickGrantPoints(amt)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-extrabold border transition-colors cursor-pointer ${
                        quickGrantPoints === amt
                          ? 'bg-amber-600 border-amber-600 text-white'
                          : 'bg-white border-amber-200 text-amber-900 hover:bg-amber-50'
                      }`}
                    >
                      +{amt.toLocaleString()}P
                    </button>
                  ))}
                  <input
                    type="number"
                    min={0}
                    step={100}
                    value={quickGrantPoints}
                    onChange={(e) => setQuickGrantPoints(Math.max(0, Number(e.target.value || 0)))}
                    className="w-24 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs font-extrabold text-slate-900 outline-none focus:ring-2 focus:ring-amber-500"
                    placeholder="직접 입력"
                  />
                  <span className="text-[11px] font-bold text-gray-500">P</span>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={quickGrantReason}
                    onChange={(e) => setQuickGrantReason(e.target.value)}
                    placeholder="지급 사유 (예: VIP 단골 감사, 정성 리뷰 보너스)"
                    className="flex-1 rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs outline-none focus:border-amber-500"
                  />
                  <button
                    type="button"
                    disabled={grantingNow || quickGrantPoints <= 0}
                    onClick={handleInstantSpecialGrant}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:bg-gray-300 text-white px-4 py-2 text-xs font-extrabold shadow-xs transition-colors cursor-pointer shrink-0"
                  >
                    <Coins className="w-3.5 h-3.5" />
                    {grantingNow
                      ? '지급 및 DB 반영 중...'
                      : `+${quickGrantPoints.toLocaleString()}P 즉시 지급`}
                  </button>
                </div>

                {grantFeedback && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-extrabold text-emerald-800">
                    {grantFeedback}
                  </div>
                )}
              </div>

              {/* #성향 태그 관리 */}
              <div className="rounded-2xl border border-emerald-100 bg-emerald-50/30 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-950">
                    <Tag className="w-3.5 h-3.5 text-emerald-600" />
                    고객 성향 #태그 (클릭으로 추가/해제)
                  </span>
                  <span className="text-[11px] text-emerald-700 font-semibold">
                    {tags.length}개 선택됨
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {Array.from(new Set([...PRESET_TAGS, ...tags])).map((tag) => {
                    const active = tags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleTag(tag)}
                        className={`px-2.5 py-1 rounded-full text-xs font-bold border transition-colors ${
                          active
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white text-gray-600 border-gray-200 hover:border-emerald-300'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newTagInput}
                    onChange={(e) => setNewTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addTag(newTagInput);
                      }
                    }}
                    placeholder="직접 태그 입력 (예: 카페인민감, 주말픽업)"
                    className="flex-1 rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => addTag(newTagInput)}
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    <Plus className="w-3.5 h-3.5" /> 태그 추가
                  </button>
                </div>
              </div>

              {/* 단골 특징 메모 */}
              <div>
                <label className="mb-1.5 block text-xs font-bold text-gray-700">
                  단골 특징 메모 (바로 수정 가능)
                </label>
                <textarea
                  rows={2}
                  value={memo}
                  onChange={(e) => setMemo(e.target.value)}
                  placeholder="예: 산미 없는 고소한 원두 선호, 핸드드립 분쇄 요청"
                  className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm focus:border-blue-500 outline-none resize-none"
                />
              </div>

              {renderCustomerPasswordResetCard()}

              {/* 구매 이력 & 최근 발송 내역 타임라인 */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-gray-200 p-4 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-gray-800">
                    <ShoppingBag className="w-4 h-4 text-blue-600" />
                    최근 주문 내역 ({customerOrders.length}건)
                  </div>
                  {customerOrders.length === 0 ? (
                    <p className="text-xs text-gray-400 py-3">
                      {purchaseCount > 0
                        ? `누적 ${purchaseCount}회 (${totalSpent.toLocaleString()}원) 구매 이력이 기록되어 있습니다.`
                        : '아직 주문 내역이 없습니다.'}
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                      {customerOrders.map((ord) => (
                        <div
                          key={ord.id}
                          className="rounded-xl bg-gray-50 border border-gray-100 p-2.5 text-xs"
                        >
                          <div className="flex justify-between font-bold text-gray-800">
                            <span className="truncate pr-2">{ord.product_name}</span>
                            <span className="shrink-0 text-blue-700">
                              {ord.amount.toLocaleString()}원
                            </span>
                          </div>
                          <div className="text-[11px] text-gray-400 mt-1 flex justify-between">
                            <span>{ord.created_at.slice(0, 10)}</span>
                            <span>{ord.payment_method}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-gray-200 p-4 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-gray-800">
                    <MessageSquare className="w-4 h-4 text-indigo-600" />
                    최근 캠페인 · 스페셜 포인트 기록 ({customerRelatedLogs.length}건)
                  </div>
                  {customerRelatedLogs.length === 0 ? (
                    <p className="text-xs text-gray-400 py-3">발송 · 지급 기록이 아직 없습니다.</p>
                  ) : (
                    <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                      {customerRelatedLogs.map((log) => {
                        const isPersonal = Boolean(
                          editingCustomer?.name &&
                            ((log.segment_name || '').includes(editingCustomer.name) ||
                              (log.message || '').includes(editingCustomer.name))
                        );
                        return (
                          <div
                            key={log.id}
                            className={`rounded-xl border p-2.5 text-xs ${
                              isPersonal
                                ? 'bg-amber-50/70 border-amber-200'
                                : 'bg-indigo-50/40 border-indigo-100/70'
                            }`}
                          >
                            <div className="flex justify-between items-center font-bold text-indigo-950 gap-2">
                              <span className="truncate">{log.segment_name}</span>
                              <span className="text-[10px] text-gray-400 shrink-0">
                                {log.created_at.slice(0, 10)}
                              </span>
                            </div>
                            <p className="text-[11px] text-gray-600 line-clamp-2 mt-1">
                              {log.message}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 탭 2: 스탬프 · 포인트 · 쿠폰 */}
          {activeTab === 'rewards' && editingCustomer && (
            <div className="space-y-5">
              {/* 디지털 스탬프 도장판 (도도포인트 스타일) */}
              <div className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50/70 to-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 text-sm font-extrabold text-amber-950">
                      <Coffee className="w-4 h-4 text-amber-600" />
                      디지털 단골 스탬프 ({stamps} / 10개)
                    </div>
                    <p className="text-xs text-amber-800/80 mt-0.5">
                      10개 완성 시 무료 보상(3,000P + 시크릿 쿠폰)을 즉시 지급할 수 있습니다.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setStamps((s) => Math.max(0, s - 1))}
                      className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs font-bold text-amber-900 hover:bg-amber-50"
                    >
                      -1
                    </button>
                    <button
                      type="button"
                      onClick={() => setStamps((s) => s + 1)}
                      className="rounded-lg bg-amber-600 px-3 py-1 text-xs font-bold text-white hover:bg-amber-700"
                    >
                      +1 적립
                    </button>
                    {stamps >= 10 && (
                      <button
                        type="button"
                        onClick={handleCompleteStampCard}
                        className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-bold text-white hover:bg-emerald-700"
                      >
                        🎁 10개 보상 전환
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-5 gap-2.5">
                  {Array.from({ length: 10 }, (_, idx) => {
                    const filled = idx < stamps;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setStamps(idx + 1)}
                        className={`h-12 rounded-xl border-2 flex flex-col items-center justify-center text-xs font-extrabold transition-all ${
                          filled
                            ? 'bg-amber-500 border-amber-600 text-white shadow-xs'
                            : 'bg-white border-dashed border-amber-200 text-amber-300 hover:border-amber-400'
                        }`}
                      >
                        <Coffee className="w-4 h-4" />
                        <span className="text-[10px] mt-0.5">{idx + 1}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 단골 포인트 (적립금) 지갑 */}
              <div className="rounded-2xl border border-blue-100 bg-blue-50/40 p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-sm font-extrabold text-blue-950">
                    <Coins className="w-4 h-4 text-blue-600" />
                    보유 단골 포인트: <span className="text-blue-700">{points.toLocaleString()} P</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[500, 1000, 3000].map((delta) => (
                      <button
                        key={delta}
                        type="button"
                        onClick={() => setPoints((p) => p + delta)}
                        className="rounded-lg bg-white border border-blue-200 px-2.5 py-1 text-xs font-bold text-blue-700 hover:bg-blue-600 hover:text-white transition"
                      >
                        +{delta.toLocaleString()}P
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setPoints((p) => Math.max(0, p - 1000))}
                      className="rounded-lg bg-white border border-rose-200 px-2.5 py-1 text-xs font-bold text-rose-600 hover:bg-rose-50"
                    >
                      -1,000P 차감
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-gray-600 shrink-0">직접 포인트 설정:</span>
                  <input
                    type="number"
                    min={0}
                    step={100}
                    value={points}
                    onChange={(e) => setPoints(Math.max(0, Number(e.target.value)))}
                    className="w-36 rounded-xl border border-gray-300 bg-white px-3 py-1.5 text-sm font-bold outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              {/* 보유 시크릿 쿠폰 관리 */}
              <div className="rounded-2xl border border-purple-100 bg-purple-50/30 p-5 space-y-3">
                <div className="flex items-center gap-1.5 text-sm font-extrabold text-purple-950">
                  <Ticket className="w-4 h-4 text-purple-600" />
                  발급된 시크릿 쿠폰 ({coupons.length}장)
                </div>
                <div className="flex flex-wrap gap-2">
                  {SECRET_COUPON_PRESETS.map((preset) => {
                    const has = coupons.includes(preset.code);
                    return (
                      <button
                        key={preset.code}
                        type="button"
                        onClick={() => toggleCoupon(preset.code)}
                        className={`rounded-xl px-3 py-2 text-xs font-bold border transition-all text-left ${
                          has
                            ? 'bg-purple-600 text-white border-purple-600 shadow-xs'
                            : 'bg-white text-gray-700 border-purple-200 hover:bg-purple-50'
                        }`}
                      >
                        <div>{preset.label}</div>
                        <div className={`text-[10px] ${has ? 'text-purple-100' : 'text-gray-400'}`}>
                          {preset.code} {has ? '· 발급됨 ✓' : '· 클릭해 지급'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* 탭 3 (또는 신규 등록): 기본 정보 입력/수정 */}
          {activeTab === 'info' && (
            <div className="space-y-4">
              {renderCustomerPasswordResetCard()}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="mb-1 block text-xs font-bold text-gray-700">고객 성함 *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="예: 김지현"
                  className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm focus:border-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-gray-700">휴대폰 번호 *</label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="010-1234-5678"
                  className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm focus:border-blue-500 outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-gray-700">이메일 주소</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="customer@example.com (이메일 발송 시 사용)"
                  className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm focus:border-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-gray-700">성별</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['', '미입력'],
                      ['male', '남자'],
                      ['female', '여자'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setGender(val)}
                      className={`py-2 rounded-xl text-xs font-bold border transition-colors ${
                        gender === val
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-gray-700">
                  생년월일 (연령 · 생일쿠폰용)
                </label>
                <input
                  type="date"
                  value={birthDate ? birthDate.slice(0, 10) : ''}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-sm focus:border-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-gray-700">누적 구매횟수 (회)</label>
                <input
                  type="number"
                  min={0}
                  value={purchaseCount}
                  onChange={(e) => setPurchaseCount(Math.max(0, Number(e.target.value)))}
                  className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm focus:border-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-gray-700">누적 결제금액 (원)</label>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={totalSpent}
                  onChange={(e) => setTotalSpent(Math.max(0, Number(e.target.value)))}
                  className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm focus:border-blue-500 outline-none"
                />
              </div>

              {isV2 && (
                <div>
                  <label className="mb-1 block text-xs font-bold text-gray-700">
                    예상 재구매 주기 (일, 선택)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={avgCycleDays}
                    onChange={(e) => setAvgCycleDays(e.target.value)}
                    placeholder="비우면 자동 계산 (예: 21)"
                    className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm focus:border-blue-500 outline-none"
                  />
                </div>
              )}

              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={marketingConsent}
                    onChange={(e) => setMarketingConsent(e.target.checked)}
                    className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-xs font-bold text-gray-700">
                    이메일 · 문자 · 카톡 마케팅 수신 동의
                  </span>
                </label>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-gray-700">단골 특징 메모</label>
                <input
                  type="text"
                  value={memo}
                  onChange={(e) => setMemo(e.target.value)}
                  placeholder="예: 산미 없는 원두 선호, 명절 선물세트 단골"
                  className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm focus:border-blue-500 outline-none"
                />
              </div>
              </div>
            </div>
          )}
        </div>

        {/* 하단 저장 푸터 */}
        <div className="px-7 py-4 border-t border-gray-100 bg-gray-50 flex justify-between items-center gap-2 shrink-0">
          <span className="text-[11px] text-gray-400">
            {editingCustomer
              ? '모든 탭의 변경사항이 [저장] 시 함께 반영됩니다.'
              : '등록 즉시 가두리 장부 및 필터링에 반영됩니다.'}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-600 hover:bg-gray-200/70"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-extrabold text-white hover:bg-blue-700 disabled:opacity-50 shadow-sm"
            >
              {saving ? '저장 중...' : editingCustomer ? '단골 정보 저장' : '고객 장부에 등록'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

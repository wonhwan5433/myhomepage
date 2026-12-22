'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Coffee,
  Coins,
  Delete,
  Gift,
  Search,
  Smartphone,
  Users,
  X,
} from 'lucide-react';
import { CrmCustomer } from './crm-intelligence';

export interface OfflinePosKioskModalProps {
  isOpen: boolean;
  onClose: () => void;
  brandName: string;
  onSaved: () => Promise<void> | void;
  customers?: CrmCustomer[];
  initialCustomer?: CrmCustomer | null;
}

const SPECIAL_REASON_PRESETS = [
  '👑 VIP 단골 감사 스페셜 포인트',
  '✍️ 정성 리뷰 작성 보너스',
  '🎂 생일 축하 특별 적립금',
  '🚚 배송 지연 · 불편 보상 적립',
  '🎉 첫 구매 응원 스페셜 포인트',
];

export function OfflinePosKioskModal({
  isOpen,
  onClose,
  brandName,
  onSaved,
  customers = [],
  initialCustomer = null,
}: OfflinePosKioskModalProps) {
  const [mode, setMode] = useState<'select' | 'phone'>(
    customers.length > 0 ? 'select' : 'phone'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');

  const [digits, setDigits] = useState('010');
  const [customerName, setCustomerName] = useState('');
  const [marketingConsent, setMarketingConsent] = useState(true);

  const [grantPoints, setGrantPoints] = useState<number>(1000);
  const [grantStamps, setGrantStamps] = useState<number>(0);
  const [reason, setReason] = useState<string>(SPECIAL_REASON_PRESETS[0]);
  const [recordMemo, setRecordMemo] = useState<boolean>(true);
  const [sendNotifyLog, setSendNotifyLog] = useState<boolean>(true);

  const [submitting, setSubmitting] = useState(false);
  const [resultMsg, setResultMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setResultMsg(null);
    if (initialCustomer) {
      setMode('select');
      setSelectedCustomerId(initialCustomer.id);
      setSearchQuery('');
    } else if (customers.length > 0) {
      setMode('select');
      setSelectedCustomerId((prev) =>
        prev && customers.some((c) => c.id === prev) ? prev : customers[0].id
      );
    } else {
      setMode('phone');
    }
  }, [isOpen, initialCustomer, customers]);

  const filteredCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q) ||
        (c.memo || '').toLowerCase().includes(q)
    );
  }, [customers, searchQuery]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) || null,
    [customers, selectedCustomerId]
  );

  if (!isOpen) return null;

  const formattedPhone =
    digits.length <= 3
      ? digits
      : digits.length <= 7
      ? `${digits.slice(0, 3)}-${digits.slice(3)}`
      : `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7, 11)}`;

  const appendDigit = (d: string) => {
    setResultMsg(null);
    setDigits((prev) => (prev.length >= 11 ? prev : prev + d));
  };

  const handleBackspace = () => {
    setResultMsg(null);
    setDigits((prev) => (prev.length > 0 ? prev.slice(0, -1) : ''));
  };

  const handleGrantSpecialPoints = async () => {
    if (grantPoints <= 0 && grantStamps <= 0) {
      setResultMsg({
        ok: false,
        text: '지급할 스페셜 포인트 또는 보너스 스탬프를 1 이상 선택해 주세요.',
      });
      return;
    }

    const cleanReason = reason.trim() || '스페셜 포인트 지급';

    if (mode === 'select') {
      if (!selectedCustomer) {
        setResultMsg({ ok: false, text: '포인트를 지급할 단골 고객을 선택해 주세요.' });
        return;
      }

      setSubmitting(true);
      setResultMsg(null);
      const nextPoints = Number(selectedCustomer.points || 0) + grantPoints;
      const nextStamps = Number(selectedCustomer.stamps || 0) + grantStamps;
      const rewardNote = `[🎁 +${grantPoints.toLocaleString()}P${
        grantStamps > 0 ? `/☕+${grantStamps}` : ''
      }: ${cleanReason}]`;
      const updatedMemo = selectedCustomer.memo
        ? `${selectedCustomer.memo} | ${rewardNote}`
        : rewardNote;

      try {
        const res = await fetch('/api/customers', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: selectedCustomer.id,
            points: nextPoints,
            stamps: nextStamps,
            ...(recordMemo ? { memo: updatedMemo } : {}),
            grantLog: {
              pointsDelta: grantPoints,
              stampsDelta: grantStamps,
              reason: cleanReason,
              notifyChannel: sendNotifyLog ? 'kakao' : 'none',
            },
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setResultMsg({
            ok: false,
            text: data.error || '스페셜 포인트 지급 처리에 실패했습니다.',
          });
        } else {
          setResultMsg({
            ok: true,
            text: `🎁 ${selectedCustomer.name}님께 +${grantPoints.toLocaleString()}P${
              grantStamps > 0 ? ` · 스탬프 +${grantStamps}개` : ''
            } 즉시 지급 & 아래쪽 고객 DB·로그 연동 완료! (보유 ${nextPoints.toLocaleString()}P)`,
          });
          await onSaved();
        }
      } catch {
        setResultMsg({ ok: false, text: '네트워크 오류가 발생했습니다.' });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // 휴대폰 번호 직접 입력 모드 (기존 단골 Upsert 또는 신규 등록과 동시에 지급)
    if (digits.length < 10) {
      setResultMsg({ ok: false, text: '휴대폰 번호 10~11자리를 모두 입력해 주세요.' });
      return;
    }

    setSubmitting(true);
    setResultMsg(null);
    try {
      const res = await fetch('/api/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: customerName.trim() || `스페셜단골(${digits.slice(-4)})`,
          phone: formattedPhone,
          marketing_consent: marketingConsent,
          stamps_delta: grantStamps,
          points_delta: grantPoints,
          memo: `스페셜 포인트 지급 (+${grantPoints.toLocaleString()}P: ${cleanReason})`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setResultMsg({ ok: false, text: data.error || '지급 처리에 실패했습니다.' });
      } else {
        const cust = data.customer;
        setResultMsg({
          ok: true,
          text: `🎁 ${cust.name}님 스페셜 포인트 +${grantPoints.toLocaleString()}P 지급 완료! (현재 보유 ${(cust.points || grantPoints).toLocaleString()}P · 스탬프 ${cust.stamps || 0}/10개)`,
        });
        setDigits('010');
        setCustomerName('');
        await onSaved();
      }
    } catch {
      setResultMsg({ ok: false, text: '네트워크 오류가 발생했습니다.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-2xl rounded-3xl bg-white shadow-2xl overflow-hidden border border-slate-200 max-h-[92vh] flex flex-col">
        {/* 헤더 */}
        <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-6 py-5 text-white flex items-center justify-between shrink-0">
          <div>
            <span className="text-[11px] font-bold text-amber-300">
              고객 DB 실시간 연동 · 특정 단골 핀포인트 리워드
            </span>
            <h3 className="text-lg font-extrabold mt-0.5 flex items-center gap-2">
              <Gift className="w-5 h-5 text-amber-400" />
              <span>{brandName} · 스페셜 포인트 즉시 지급</span>
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 본문 */}
        <div className="p-6 space-y-5 overflow-y-auto flex-1">
          {/* 대상 지정 방식 탭 */}
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1.5">
            <button
              type="button"
              onClick={() => {
                setMode('select');
                setResultMsg(null);
              }}
              className={`rounded-xl py-2 px-3 text-xs font-extrabold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                mode === 'select'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5 text-indigo-600" />
              <span>기존 단골 DB에서 선택 ({customers.length}명)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('phone');
                setResultMsg(null);
              }}
              className={`rounded-xl py-2 px-3 text-xs font-extrabold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                mode === 'phone'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5 text-amber-600" />
              <span>휴대폰 번호로 직접 입력/신규 지급</span>
            </button>
          </div>

          {mode === 'select' ? (
            <div className="space-y-3">
              {/* 단골 검색 */}
              <div className="relative">
                <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="지급할 단골 이름, 휴대폰 번호, 메모 검색..."
                  className="w-full rounded-xl border border-gray-300 pl-10 pr-3.5 py-2 text-xs font-medium outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
              </div>

              {/* 단골 리스트 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1">
                {filteredCandidates.length === 0 ? (
                  <div className="col-span-2 py-6 text-center text-xs text-gray-400">
                    검색 조건에 맞는 단골이 없습니다.
                  </div>
                ) : (
                  filteredCandidates.map((cust) => {
                    const isSelected = cust.id === selectedCustomerId;
                    const pts = Number(cust.points || 0);
                    const stp = Number(cust.stamps || 0);
                    return (
                      <button
                        key={cust.id}
                        type="button"
                        onClick={() => {
                          setSelectedCustomerId(cust.id);
                          setResultMsg(null);
                        }}
                        className={`text-left rounded-xl border p-2.5 transition-all cursor-pointer ${
                          isSelected
                            ? 'border-amber-500 bg-amber-50/70 ring-2 ring-amber-400/50'
                            : 'border-gray-200 bg-white hover:border-indigo-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-extrabold text-gray-900">
                            {cust.name}
                          </span>
                          <span className="text-[11px] font-extrabold text-amber-700">
                            {pts.toLocaleString()}P
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-gray-500 mt-0.5">
                          <span>{cust.phone}</span>
                          <span>
                            {cust.purchase_count}회 · ☕ {stp}/10
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              {/* 선택된 단골 실시간 반영 미리보기 */}
              {selectedCustomer && (
                <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-3.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold text-indigo-950">
                      선택된 단골: {selectedCustomer.name} ({selectedCustomer.phone})
                    </div>
                    <div className="text-[11px] text-indigo-700 mt-0.5">
                      지급 즉시 아래쪽 고객 DB 포인트·메모·발송 로그가 자동 업데이트됩니다.
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-gray-500">포인트 변동 예정</div>
                    <div className="text-sm font-black text-indigo-900">
                      {Number(selectedCustomer.points || 0).toLocaleString()}P →{' '}
                      <span className="text-amber-600">
                        {(Number(selectedCustomer.points || 0) + grantPoints).toLocaleString()}P
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 text-center">
                <div className="text-xs font-bold text-slate-500 mb-1">
                  휴대폰 번호를 입력하면 기존 단골 DB 조회 후 합산(신규면 자동 등록)됩니다
                </div>
                <div className="text-xl font-black tracking-wider text-slate-900 font-mono">
                  {formattedPhone || '010-'}
                </div>
              </div>

              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="성함 입력 (기존 단골이면 생략 가능)"
                className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-xs outline-none focus:border-amber-500"
              />

              <div className="grid grid-cols-3 gap-1.5">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9', '010', '0'].map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      if (key === '010') {
                        setDigits('010');
                        setResultMsg(null);
                      } else {
                        appendDigit(key);
                      }
                    }}
                    className="h-10 rounded-xl border border-gray-200 bg-white hover:bg-amber-50 active:scale-95 text-sm font-extrabold text-gray-900 shadow-2xs transition cursor-pointer"
                  >
                    {key}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handleBackspace}
                  className="h-10 rounded-xl border border-gray-200 bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-700 cursor-pointer"
                  title="지우기"
                >
                  <Delete className="w-4 h-4" />
                </button>
              </div>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={marketingConsent}
                  onChange={(e) => setMarketingConsent(e.target.checked)}
                  className="w-4 h-4 rounded text-amber-600 focus:ring-amber-500"
                />
                <span className="text-xs font-semibold text-gray-600">
                  혜택 · 포인트 안내 문자/카카오톡 수신 동의
                </span>
              </label>
            </div>
          )}

          {/* 스페셜 포인트 금액 & 보너스 스탬프 선택 */}
          <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-amber-950 flex items-center gap-1.5">
                <Coins className="w-4 h-4 text-amber-600" />
                지급할 스페셜 포인트
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  step={100}
                  value={grantPoints}
                  onChange={(e) => setGrantPoints(Math.max(0, Number(e.target.value || 0)))}
                  className="w-28 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs font-extrabold text-right text-slate-900 outline-none focus:ring-2 focus:ring-amber-500"
                />
                <span className="text-xs font-bold text-amber-900">P</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[500, 1000, 3000, 5000, 10000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setGrantPoints(amt)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-extrabold border transition-colors cursor-pointer ${
                    grantPoints === amt
                      ? 'bg-amber-500 border-amber-600 text-white shadow-2xs'
                      : 'bg-white border-amber-200 text-amber-900 hover:bg-amber-100/70'
                  }`}
                >
                  +{amt.toLocaleString()}P
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-amber-200/70">
              <span className="text-[11px] font-bold text-amber-900 flex items-center gap-1">
                <Coffee className="w-3.5 h-3.5 text-amber-700" />
                보너스 스탬프 함께 적립 (선택)
              </span>
              <div className="flex items-center gap-1">
                {[0, 1, 2, 5].map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setGrantStamps(cnt)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border cursor-pointer ${
                      grantStamps === cnt
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    {cnt === 0 ? '없음' : `+${cnt}개`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 지급 사유 & DB/알림 연동 옵션 */}
          <div className="space-y-2.5">
            <span className="block text-xs font-extrabold text-gray-800">
              지급 사유 (고객 DB 메모 · 발송 기록 연동)
            </span>
            <div className="flex flex-wrap gap-1.5">
              {SPECIAL_REASON_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setReason(preset)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold border cursor-pointer transition-colors ${
                    reason === preset
                      ? 'bg-indigo-600 border-indigo-600 text-white'
                      : 'bg-gray-50 border-gray-200 text-gray-600 hover:border-indigo-300'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="지급 사유를 직접 입력하세요"
              className="w-full rounded-xl border border-gray-300 px-3.5 py-2 text-xs outline-none focus:border-indigo-500"
            />

            {mode === 'select' && (
              <div className="flex flex-wrap gap-4 pt-1">
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={recordMemo}
                    onChange={(e) => setRecordMemo(e.target.checked)}
                    className="rounded text-indigo-600"
                  />
                  단골 메모(DB)에 지급 사유 함께 기록
                </label>
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sendNotifyLog}
                    onChange={(e) => setSendNotifyLog(e.target.checked)}
                    className="rounded text-indigo-600"
                  />
                  포인트 지급 안내 알림 로그(ROAS·360°차트) 동시 기록
                </label>
              </div>
            )}
          </div>

          {resultMsg && (
            <div
              className={`rounded-xl p-3 text-xs font-extrabold flex items-center gap-2 ${
                resultMsg.ok
                  ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                  : 'bg-rose-50 text-rose-800 border border-rose-200'
              }`}
            >
              {resultMsg.ok && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
              <span>{resultMsg.text}</span>
            </div>
          )}

          <button
            type="button"
            disabled={submitting || (mode === 'select' && !selectedCustomer)}
            onClick={handleGrantSpecialPoints}
            className="w-full rounded-2xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 py-3.5 text-sm font-black text-white shadow-md flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <Gift className="w-4 h-4" />
            <span>
              {submitting
                ? '스페셜 포인트 지급 & DB 반영 중...'
                : mode === 'select' && selectedCustomer
                  ? `${selectedCustomer.name}님께 +${grantPoints.toLocaleString()}P${
                      grantStamps > 0 ? ` · 스탬프 +${grantStamps}개` : ''
                    } 즉시 지급하기`
                  : `+${grantPoints.toLocaleString()}P 스페셜 포인트 즉시 지급하기`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

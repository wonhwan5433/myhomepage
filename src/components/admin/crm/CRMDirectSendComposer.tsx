'use client';

import React, { useEffect, useState } from 'react';
import {
  Mail,
  MessageCircle,
  MessageSquare,
  Send,
  Users,
  Bold,
  Underline,
  ChevronDown,
  ChevronUp,
  RotateCcw,
} from 'lucide-react';
import { CustomerProfile } from '@/types/store';
import {
  AiCopySituation,
  CrmPackVersion,
  formatAdvertisingCompliance,
  generateAiMarketingCopy,
  upsertCouponSnippetInText,
} from './crm-intelligence';
import {
  CustomerQuickPresetKey,
  getPresetTemplateMapping,
} from './crm-workspace-helpers';
import {
  SmartMessageAssistPanel,
  getManualBasicTemplates,
} from './SmartMessageAssistPanel';

export interface MonthlyEventItem {
  id: string;
  month_label: string;
  title: string;
  sms_template: string;
  target_segment?: string;
}

interface CRMDirectSendComposerProps {
  brandName: string;
  solapiConnected: boolean;
  selectedIds: Set<string>;
  filteredIds: string[];
  targetCustomers: CustomerProfile[];
  segmentLabel: string;
  packVersion?: CrmPackVersion;
  mode?: 'manual' | 'preset';
  composerId?: string;
  monthlyEvents?: MonthlyEventItem[];
  activeQuickPreset?: CustomerQuickPresetKey;
  presetCounts?: Record<CustomerQuickPresetKey, number>;
  isRecipientListOpen?: boolean;
  onToggleRecipientList?: () => void;
  onClearSelectedIds?: () => void;
  recipientListContent?: React.ReactNode;
  onApplyRecommendedPreset?: (preset: CustomerQuickPresetKey) => void;
  externalPrefill?: {
    message: string;
    channel?: 'sms' | 'kakao' | 'email';
    couponCode?: string;
    situation?: AiCopySituation;
    eventId?: string;
    nonce: number;
  } | null;
  onSent: () => Promise<void> | void;
}

export function CRMDirectSendComposer({
  brandName,
  solapiConnected,
  selectedIds,
  filteredIds: _filteredIds,
  targetCustomers,
  segmentLabel,
  packVersion = 'v2',
  mode = 'preset',
  composerId = 'direct-send-composer',
  monthlyEvents,
  activeQuickPreset = 'all',
  presetCounts,
  isRecipientListOpen = false,
  onToggleRecipientList,
  onClearSelectedIds,
  recipientListContent,
  onApplyRecommendedPreset,
  externalPrefill,
  onSent,
}: CRMDirectSendComposerProps) {
  const [channel, setChannel] = useState<'sms' | 'kakao' | 'email'>('kakao');
  const [subject, setSubject] = useState<string>(() =>
    mode === 'manual'
      ? getManualBasicTemplates(brandName)[0]?.subject ||
        `[${brandName}] #{name}님, 늘 찾아주셔서 진심으로 감사합니다`
      : `[${brandName}] #{name} 단골님께 드리는 감사 혜택 안내`
  );
  const initialPresetCoupon = mode === 'preset' && packVersion !== 'v1' ? 'SECRET3000' : '';
  const [messageBody, setMessageBody] = useState<string>(() => {
    if (mode === 'manual') {
      return (
        getManualBasicTemplates(brandName)[0]?.body ||
        `[${brandName}] #{name}님 안녕하세요! 늘 변함없이 찾아주셔서 진심으로 감사합니다 😊`
      );
    }
    const starter = generateAiMarketingCopy({
      brandName,
      situation: 'all_notice',
      tone: 'friendly',
      couponCode: initialPresetCoupon || undefined,
    })[0];
    return (
      starter?.body ||
      `[${brandName}] #{name} 단골님 안녕하세요! 오늘 하루 단골님께만 드리는 특별 혜택을 확인해 보세요.`
    );
  });
  const [selectedCoupon, setSelectedCoupon] = useState<string>(initialPresetCoupon);
  const [syncedSituation, setSyncedSituation] = useState<{
    situation: AiCopySituation;
    nonce: number;
  } | null>(null);
  const [syncedEventId, setSyncedEventId] = useState<{
    eventId: string;
    nonce: number;
  } | null>(null);
  const [includeCompliance, setIncludeCompliance] = useState<boolean>(true);
  const [scheduleMode, setScheduleMode] = useState<'now' | 'scheduled'>('now');
  const [scheduledAt, setScheduledAt] = useState<string>('');
  const [sending, setSending] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  useEffect(() => {
    if (brandName && brandName !== '내 가게') {
      setSubject((prev) => prev.replace(/\[내 가게\]/g, `[${brandName}]`));
      setMessageBody((prev) => prev.replace(/\[내 가게\]/g, `[${brandName}]`));
    }
  }, [brandName]);

  useEffect(() => {
    if (externalPrefill && externalPrefill.message) {
      setMessageBody(externalPrefill.message);
      if (externalPrefill.channel) {
        setChannel(externalPrefill.channel);
      }
      if (typeof externalPrefill.couponCode === 'string') {
        setSelectedCoupon(externalPrefill.couponCode);
      }
      if (externalPrefill.eventId) {
        setSyncedEventId({ eventId: externalPrefill.eventId, nonce: externalPrefill.nonce });
        setSyncedSituation(null);
      } else if (externalPrefill.situation) {
        setSyncedSituation({ situation: externalPrefill.situation, nonce: externalPrefill.nonce });
        setSyncedEventId(null);
      }
      setFeedback(null);
    }
  }, [externalPrefill]);

  const rawCandidates =
    selectedIds.size > 0
      ? targetCustomers.filter((c) => selectedIds.has(c.id))
      : targetCustomers;
  const sendableCustomers = rawCandidates.filter(
    (c) =>
      c.marketing_consent &&
      (channel === 'email'
        ? Boolean(c.email && c.email.includes('@'))
        : Boolean(c.phone && c.phone.trim()))
  );
  const excludedCount = Math.max(0, rawCandidates.length - sendableCustomers.length);
  const targetIds = sendableCustomers.map((c) => c.id);
  const sampleName = sendableCustomers[0]?.name || targetCustomers[0]?.name || '김단골';

  const finalDispatchText =
    channel === 'email'
      ? messageBody
      : formatAdvertisingCompliance(messageBody, brandName, includeCompliance);

  const byteLength = new Blob([finalDispatchText]).size;
  const smsMsgType = byteLength <= 90 ? 'SMS 단문' : 'LMS 장문';
  const renderedPreviewBody = finalDispatchText.replace(
    /#\{name\}|\{\{이름\}\}|#\{회원명\}/g,
    sampleName
  );
  const renderedPreviewSubject = subject.replace(
    /#\{name\}|\{\{이름\}\}|#\{회원명\}/g,
    sampleName
  );

  const wrapEmailSelection = (before: string, after: string) => {
    setMessageBody((prev) => `${prev}${before}${after}`);
  };

  const handleDispatch = async () => {
    if (targetIds.length === 0) {
      setFeedback({ ok: false, msg: '발송할 대상 고객이 없습니다. 위 조건 또는 체크박스를 확인해 주세요.' });
      return;
    }
    if (!messageBody.trim()) {
      setFeedback({ ok: false, msg: '보낼 메시지 본문을 입력해 주세요.' });
      return;
    }
    if (channel === 'email' && !subject.trim()) {
      setFeedback({ ok: false, msg: '이메일 제목을 입력해 주세요.' });
      return;
    }
    if (scheduleMode === 'scheduled' && !scheduledAt) {
      setFeedback({ ok: false, msg: '예약 발송 일시를 선택해 주세요.' });
      return;
    }

    setSending(true);
    setFeedback(null);

    try {
      if (channel === 'sms') {
        if (scheduleMode === 'now') {
          try {
            const gdrRes = await fetch('/api/gdr/send', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                channel: 'sms',
                customerIds: targetIds,
                segmentName: segmentLabel,
                message: finalDispatchText,
              }),
            });
            if (
              gdrRes.ok &&
              gdrRes.headers.get('content-type')?.includes('application/json')
            ) {
              const gdrData = await gdrRes.json();
              if (!gdrData?.notGdrMode) {
                if (selectedCoupon) {
                  await fetch('/api/customers', {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      grantCouponIds: targetIds,
                      couponCode: selectedCoupon,
                    }),
                  }).catch(() => {});
                }
                setFeedback({ ok: true, msg: gdrData.message });
                window.dispatchEvent(new Event('gdr-wallet-refresh'));
                await onSent();
                return;
              }
            }
          } catch {
            // 본체 GDR 엔드포인트 미존재 시 /api/crm/send-sms로 진행
          }
        }

        const res = await fetch('/api/crm/send-sms', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerIds: targetIds,
            segmentName: segmentLabel,
            message: finalDispatchText,
            couponCode: selectedCoupon || undefined,
            scheduledAt: scheduleMode === 'scheduled' ? scheduledAt : null,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setFeedback({ ok: false, msg: data.error || '문자 발송 실패' });
        } else {
          setFeedback({ ok: true, msg: data.message });
          await onSent();
        }
        return;
      }

      if (channel === 'kakao') {
        const res = await fetch('/api/marketing/kakao', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerIds: targetIds,
            templateId: 'custom_message',
            templateName:
              mode === 'preset'
                ? '프리셋 · 이벤트 타겟 발송 (친구톡 · 문자 자동대체)'
                : '수동 직접 선택 발송 (친구톡 · 문자 자동대체)',
            message: finalDispatchText,
            segmentName: segmentLabel,
            couponCode: selectedCoupon || undefined,
            scheduledAt: scheduleMode === 'scheduled' ? scheduledAt : null,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setFeedback({ ok: false, msg: data.error || '카카오톡 발송 실패' });
        } else {
          setFeedback({ ok: true, msg: data.message });
          await onSent();
        }
        return;
      }

      const res = await fetch('/api/marketing/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerIds: targetIds,
          subject,
          message: messageBody,
          segmentName: segmentLabel,
          couponCode: selectedCoupon || undefined,
          scheduledAt: scheduleMode === 'scheduled' ? scheduledAt : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ ok: false, msg: data.error || '이메일 발송에 실패했습니다.' });
      } else {
        setFeedback({ ok: true, msg: data.message });
        await onSent();
      }
    } catch {
      setFeedback({ ok: false, msg: '네트워크 오류로 발송 요청을 처리하지 못했습니다.' });
    } finally {
      setSending(false);
    }
  };

  const targetPreviewText =
    sendableCustomers.length > 0
      ? `(${sendableCustomers
          .slice(0, 4)
          .map((c) => c.name)
          .join(', ')}${sendableCustomers.length > 4 ? ` 외 ${sendableCustomers.length - 4}명` : ''})`
      : '(발송 가능한 수신동의 손님 없음)';

  return (
    <div id={composerId} className="space-y-4">
      {/* 발송 대상 & 수단 선택 상단 바 */}
      <div className="rounded-2xl border border-indigo-200 bg-white p-4 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-black text-slate-900 flex flex-wrap items-center gap-2">
              {mode === 'manual' ? (
                selectedIds.size > 0 ? (
                  <span>
                    위 명단에서 체크한 손님{' '}
                    <strong className="text-indigo-700">{targetIds.length}명</strong>에게 직접 발송
                  </span>
                ) : (
                  <span>
                    위 조건으로 걸러진 손님{' '}
                    <strong className="text-indigo-700">{targetIds.length}명</strong>에게 직접 발송
                  </span>
                )
              ) : selectedIds.size > 0 ? (
                <>
                  <span>
                    프리셋 명단 중 체크한 손님{' '}
                    <strong className="text-indigo-700">{targetIds.length}명</strong>에게 발송
                  </span>
                  <span className="text-[11.5px] font-medium text-slate-500">
                    {targetPreviewText}
                  </span>
                  {onClearSelectedIds && (
                    <button
                      type="button"
                      onClick={onClearSelectedIds}
                      className="inline-flex items-center gap-0.5 text-[11px] font-bold text-violet-700 hover:text-violet-900 underline cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      개별 선택 초기화
                    </button>
                  )}
                </>
              ) : activeQuickPreset !== 'all' ? (
                <>
                  <span>
                    선택된 프리셋{' '}
                    <span className="rounded-lg bg-indigo-100 px-2 py-0.5 text-xs font-extrabold text-indigo-800">
                      {getPresetTemplateMapping(activeQuickPreset).label}
                    </span>{' '}
                    손님 <strong className="text-indigo-700">{targetIds.length}명</strong>에게 발송
                  </span>
                  <span className="text-[11.5px] font-medium text-slate-500">
                    {targetPreviewText}
                  </span>
                  {onApplyRecommendedPreset && (
                    <button
                      type="button"
                      onClick={() => onApplyRecommendedPreset('all')}
                      className="text-[11px] font-bold text-slate-500 hover:text-indigo-700 underline cursor-pointer"
                    >
                      전체 고객으로 변경
                    </button>
                  )}
                </>
              ) : (
                <>
                  <span>
                    전체 단골 손님{' '}
                    <strong className="text-indigo-700">{targetIds.length}명</strong>에게 프리셋 발송
                  </span>
                  <span className="text-[11.5px] font-medium text-slate-500">
                    {targetPreviewText}
                  </span>
                </>
              )}
              {excludedCount > 0 && (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                  수신거부·연락처미등록 {excludedCount}명 제외됨
                </span>
              )}
              {channel === 'sms' && (
                <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-bold text-white">
                  {smsMsgType} ({byteLength} byte)
                </span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-slate-500">
                ※ 마케팅 수신 거부 고객은 실제 발송 시 자동으로 제외됩니다.
              </span>
              {mode === 'preset' && onToggleRecipientList && (
                <button
                  type="button"
                  onClick={onToggleRecipientList}
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 px-2.5 py-0.5 text-[11px] font-extrabold text-indigo-800 transition cursor-pointer"
                >
                  <span>
                    {isRecipientListOpen ? '명단 접기' : '명단 펼쳐서 개별 제외/확인하기'}
                  </span>
                  {isRecipientListOpen ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* 발송 수단 선택 (카카오톡 / 문자 / 이메일) */}
        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl shrink-0">
          <button
            type="button"
            onClick={() => {
              setChannel('kakao');
              setFeedback(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-extrabold transition cursor-pointer ${
              channel === 'kakao'
                ? 'bg-[#FEE500] text-[#3C1E1E] shadow-xs'
                : 'text-slate-600 hover:bg-white/70'
            }`}
          >
            <MessageCircle className="w-3.5 h-3.5" />
            카카오톡 발송
          </button>
          <button
            type="button"
            onClick={() => {
              setChannel('sms');
              setFeedback(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-extrabold transition cursor-pointer ${
              channel === 'sms'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:bg-white/70'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            문자 (SMS/LMS)
          </button>
          <button
            type="button"
            onClick={() => {
              setChannel('email');
              setFeedback(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-extrabold transition cursor-pointer ${
              channel === 'email'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-white/70'
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            이메일 발송
          </button>
        </div>
      </div>

      {/* 접이식 대상 명단 표 (2번 프리셋 탭에서 펼쳐서 개별 제외/확인) */}
      {isRecipientListOpen && recipientListContent && (
        <div className="rounded-2xl border border-indigo-100 bg-white p-4 shadow-xs">
          {recipientListContent}
        </div>
      )}

      {/* 좌측: 말투·상황·이달의이벤트 -> 본문 수정 -> 쿠폰 연결 -> 발송 시점 / 우측: 실시간 미리보기 & 발송 실행 */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <SmartMessageAssistPanel
            brandName={brandName}
            channel={channel}
            mode={mode}
            packVersion={packVersion}
            selectedCoupon={selectedCoupon}
            monthlyEvents={mode === 'preset' ? monthlyEvents : undefined}
            activeQuickPreset={mode === 'preset' ? activeQuickPreset : undefined}
            presetCounts={mode === 'preset' ? presetCounts : undefined}
            syncedSituation={mode === 'preset' ? syncedSituation : null}
            syncedEventId={mode === 'preset' ? syncedEventId : null}
            onSelectRecommendedTarget={
              mode === 'preset'
                ? (preset, couponCode) => {
                    setSelectedCoupon(couponCode);
                    if (preset !== null && onApplyRecommendedPreset) {
                      onApplyRecommendedPreset(preset);
                    }
                  }
                : undefined
            }
            onChangeCouponText={(code, benefitText) => {
              setSelectedCoupon(code);
              setMessageBody((prev) => upsertCouponSnippetInText(prev, code, benefitText));
            }}
            onApplyAiCopy={(variant) => {
              if (variant.subject) setSubject(variant.subject);
              setMessageBody(variant.body);
            }}
            includeCompliance={includeCompliance}
            onToggleCompliance={setIncludeCompliance}
            scheduleMode={scheduleMode}
            onChangeScheduleMode={setScheduleMode}
            scheduledAt={scheduledAt}
            onChangeScheduledAt={setScheduledAt}
          >
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-slate-800">
                  ✏️ 메시지 본문 직접 작성 · 자유 수정
                </span>
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setMessageBody((prev) => `${prev}#{name}`)}
                    className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-extrabold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                  >
                    + 고객 성함(#&#123;name&#125;) 넣기
                  </button>
                  {channel === 'email' && (
                    <>
                      <button
                        type="button"
                        onClick={() => wrapEmailSelection('<b>', '</b>')}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Bold className="w-3 h-3" /> 굵게
                      </button>
                      <button
                        type="button"
                        onClick={() => wrapEmailSelection('<u>', '</u>')}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Underline className="w-3 h-3" /> 밑줄
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCoupon('');
                      setMessageBody(`[${brandName}] #{name}님 안녕하세요! `);
                    }}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    새로 쓰기
                  </button>
                </div>
              </div>

              {channel === 'email' && (
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    이메일 제목
                  </label>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder={`예: [${brandName}] #{name}님을 위한 단골 혜택 안내`}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs sm:text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              )}

              <textarea
                rows={6}
                value={messageBody}
                onChange={(e) => setMessageBody(e.target.value)}
                placeholder="위 샘플을 고른 뒤 우리 가게 메뉴·혜택으로 자유롭게 수정해 보세요."
                className="w-full rounded-2xl border border-slate-300 bg-slate-50/40 px-4 py-3 text-xs sm:text-sm leading-relaxed text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </SmartMessageAssistPanel>
        </div>

        {/* 우측: 실시간 수신 샘플 미리보기 & 발송 실행 */}
        <div className="xl:col-span-5 space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-slate-900 p-5 text-white shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-extrabold text-indigo-200">
                실시간 손님 수신 화면 미리보기
              </span>
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                샘플: {sampleName}님
              </span>
            </div>

            {channel === 'email' ? (
              <div className="rounded-2xl bg-white text-slate-900 p-4 space-y-2.5">
                <div className="border-b border-gray-100 pb-2">
                  <div className="text-[11px] text-gray-400">From: {brandName}</div>
                  <div className="text-sm font-extrabold text-gray-900 mt-0.5">
                    {renderedPreviewSubject}
                  </div>
                </div>
                <div className="text-xs leading-relaxed text-gray-700 whitespace-pre-wrap min-h-[140px]">
                  {renderedPreviewBody}
                </div>
              </div>
            ) : channel === 'kakao' ? (
              <div className="rounded-2xl bg-[#BACEE0] p-4 text-slate-900">
                <div className="text-center text-[11px] font-bold text-[#3C1E1E] mb-2">
                  {brandName} 카카오톡 채널
                </div>
                <div className="rounded-2xl bg-white overflow-hidden shadow-sm">
                  <div className="bg-[#FEE500] px-3.5 py-2 flex items-center justify-between text-[11px] font-extrabold text-[#3C1E1E]">
                    <span>카카오톡 알림</span>
                    <span className="text-[10px] bg-black/10 px-1.5 py-0.5 rounded">친구톡·대체문자</span>
                  </div>
                  <div className="p-3.5 text-xs leading-relaxed text-gray-800 whitespace-pre-wrap min-h-[120px]">
                    {renderedPreviewBody}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-white/10 p-4 text-xs leading-relaxed text-slate-100 whitespace-pre-wrap min-h-[150px]">
                {renderedPreviewBody}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
            {feedback && (
              <div
                className={`rounded-xl border px-3.5 py-2.5 text-xs font-bold leading-relaxed ${
                  feedback.ok
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-rose-200 bg-rose-50 text-rose-800'
                }`}
              >
                {feedback.msg}
              </div>
            )}

            <button
              type="button"
              disabled={sending || targetIds.length === 0}
              onClick={handleDispatch}
              className={`w-full rounded-xl py-3.5 px-4 text-sm font-extrabold shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 ${
                channel === 'kakao'
                  ? 'bg-[#FEE500] hover:bg-[#F4DC00] text-[#3C1E1E]'
                  : channel === 'email'
                  ? 'bg-blue-600 hover:bg-blue-700 text-white'
                  : 'bg-slate-900 hover:bg-slate-800 text-white'
              }`}
            >
              <Send className="w-4 h-4" />
              {sending
                ? '발송 처리 중...'
                : scheduleMode === 'scheduled'
                ? `${targetIds.length}명에게 ${
                    channel === 'kakao' ? '카카오톡' : channel === 'email' ? '이메일' : '문자'
                  } 예약 발송`
                : channel === 'kakao'
                ? `${targetIds.length}명에게 카카오톡 발송하기`
                : channel === 'email'
                ? `${targetIds.length}명에게 이메일 발송하기`
                : solapiConnected
                ? `${targetIds.length}명에게 실제 문자 발송하기`
                : `${targetIds.length}명에게 문자 발송 시뮬레이션`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Ticket,
  ShieldAlert,
  CalendarClock,
  Sparkles,
  Check,
  ShieldCheck,
  Megaphone,
} from 'lucide-react';
import {
  AiCopySituation,
  AiCopyTone,
  AiCopyVariant,
  CrmPackVersion,
  SECRET_COUPON_PRESETS,
  SecretCouponPreset,
  generateAiMarketingCopy,
  isNightTimeHours,
  loadMergedCouponPresets,
  upsertCouponSnippetInText,
} from './crm-intelligence';
import {
  CustomerQuickPresetKey,
  getSituationPresetMapping,
  resolveMonthlyEventTarget,
} from './crm-workspace-helpers';

export interface ExtraMessageTemplate {
  id: string;
  label: string;
  active?: boolean;
  onSelect: () => void;
}

export interface MonthlyEventTemplate {
  id: string;
  month_label: string;
  title: string;
  sms_template: string;
  target_segment?: string;
}

export interface ManualBasicTemplate {
  key: 'greeting' | 'store_notice' | 'new_arrival' | 'flash_benefit' | 'personal_care';
  label: string;
  subject: string;
  body: string;
}

export const MANUAL_BASIC_TEMPLATES: ManualBasicTemplate[] = [
  {
    key: 'greeting',
    label: '👋 기본 안부 · 감사 인사',
    subject: '[#{brand}] #{name}님, 늘 찾아주셔서 진심으로 감사합니다',
    body: '[#{brand}] #{name}님 안녕하세요! 늘 변함없이 찾아주셔서 진심으로 감사합니다 😊 오늘도 기분 좋고 편안한 하루 보내시길 바라며, 필요하신 점이 있으면 언제든 편하게 들러주세요!',
  },
  {
    key: 'store_notice',
    label: '📢 매장 공지 · 영업/휴무 안내',
    subject: '[#{brand}] #{name}님께 매장 이용 및 일정 안내드립니다',
    body: '[#{brand}] 안녕하세요 #{name}님! 매장 이용에 불편 없으시도록 운영 일정을 미리 안내드립니다.\n\n• 안내 일정: [날짜/시간 입력]\n• 상세 내용: [휴무/변경사항 입력]\n\n방문 및 주문 시 참고 부탁드립니다. 감사합니다!',
  },
  {
    key: 'new_arrival',
    label: '✨ 신상품 · 신메뉴 출시 소식',
    subject: '[#{brand}] #{name}님! 정성껏 준비한 신상품 소식을 전해드립니다',
    body: '[#{brand}] #{name}님 안녕하세요! 오랫동안 정성껏 준비한 새로운 메뉴(상품)가 출시되어 반가운 마음으로 먼저 소식 전해드립니다 ✨ 지금 바로 확인해 보세요!',
  },
  {
    key: 'flash_benefit',
    label: '⚡ 깜짝 혜택 · 타임/날씨 특가',
    subject: '[#{brand}] #{name}님께만 드리는 오늘의 깜짝 혜택 안내',
    body: '[#{brand}] #{name}님! 오늘 하루 찾아주시는 분들께만 드리는 깜짝 특별 혜택을 준비했습니다 ⚡ 한정 수량 소진 전 기분 좋은 혜택을 챙겨보세요!',
  },
  {
    key: 'personal_care',
    label: '💬 1:1 개별 안내 · 예약/주문 확인',
    subject: '[#{brand}] #{name}님, 요청하신 주문·예약 관련 안내드립니다',
    body: '[#{brand}] #{name}님 안녕하세요! 주문(예약/문의)해 주신 건 관련하여 안내 말씀드립니다.\n\n• 안내 사항: [상세 안내 내용 입력]\n\n추가로 궁금하신 점은 언제든 편하게 문의해 주세요. 감사합니다!',
  },
];

export function getManualBasicTemplates(brandName: string): ManualBasicTemplate[] {
  const safeBrand = brandName || '내 가게';
  return MANUAL_BASIC_TEMPLATES.map((tpl) => ({
    ...tpl,
    subject: tpl.subject.replace(/#\{brand\}/g, safeBrand),
    body: tpl.body.replace(/#\{brand\}/g, safeBrand),
  }));
}

interface SmartMessageAssistPanelProps {
  brandName: string;
  channel: 'sms' | 'kakao' | 'email';
  mode?: 'preset' | 'manual';
  packVersion?: CrmPackVersion;
  selectedCoupon: string;
  onSelectCoupon?: (code: string) => void;
  onInsertCouponSnippet?: (snippet: string) => void;
  onChangeCouponText?: (code: string, benefitText?: string) => void;
  onApplyAiCopy: (variant: AiCopyVariant) => void;
  includeCompliance?: boolean;
  onToggleCompliance?: (val: boolean) => void;
  scheduleMode: 'now' | 'scheduled';
  onChangeScheduleMode: (mode: 'now' | 'scheduled') => void;
  scheduledAt: string;
  onChangeScheduledAt: (dt: string) => void;
  extraTemplates?: ExtraMessageTemplate[];
  monthlyEvents?: MonthlyEventTemplate[];
  activeQuickPreset?: CustomerQuickPresetKey;
  presetCounts?: Record<CustomerQuickPresetKey, number>;
  syncedSituation?: { situation: AiCopySituation; nonce: number } | null;
  syncedEventId?: { eventId: string; nonce: number } | null;
  onSelectRecommendedTarget?: (preset: CustomerQuickPresetKey | null, couponCode: string) => void;
  children: React.ReactNode;
}

const ALL_SITUATIONS: { value: AiCopySituation; label: string; basic?: boolean }[] = [
  { value: 'all_notice', label: '📣 전체 단골 안부', basic: true },
  { value: 'welcome', label: '🌱 첫 가입·미구매 환영', basic: true },
  { value: 'first_repeat', label: '🛍️ 첫 구매(1회) 재방문' },
  { value: 'winback_30d', label: '📅 1달(30~59일) 미방문' },
  { value: 'winback', label: '💌 2달(60일+) 미방문', basic: true },
  { value: 'high_spender', label: '💎 10만원 이상 우수고객' },
  { value: 'vip_early', label: '👑 3회 이상 단골 선발매', basic: true },
  { value: 'birthday', label: '🎂 이달의 생일 축하' },
  { value: 'replenish', label: '⏰ 재구매 시기 도래' },
  { value: 'rain_weather', label: '☔ 비 오는 날 쿠폰', basic: true },
  { value: 'weekend_deal', label: '🔥 주말 깜짝특가' },
];

const TONES: { value: AiCopyTone; label: string }[] = [
  { value: 'friendly', label: '다정·친근한' },
  { value: 'premium', label: '정중·격식' },
  { value: 'urgent', label: '혜택·마감 강조' },
];

function getTomorrowPresetDateTime(hourStr: string): string {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hourStr}`;
}

function formatMonthlyEventCopy(
  ev: MonthlyEventTemplate,
  tone: AiCopyTone,
  brandName: string,
  couponCode?: string
): AiCopyVariant {
  let body = ev.sms_template.replace(/#{brand}/g, brandName).trim();
  if (tone === 'premium') {
    body = `${body}\n\n변함없는 성원에 깊이 감사드립니다.\n${brandName} 드림`;
  } else if (tone === 'urgent') {
    body = `[마감 임박 혜택] ${body}\n\n준비된 혜택 소진 전 지금 바로 확인해 보세요!`;
  }
  if (couponCode) {
    body = upsertCouponSnippetInText(body, couponCode);
  }
  return {
    id: ev.id,
    title: ev.title,
    subject: `[${brandName}] #{name}님, ${ev.title}`,
    body,
  };
}

export function SmartMessageAssistPanel({
  brandName,
  channel,
  mode = 'preset',
  packVersion = 'v2',
  selectedCoupon,
  onSelectCoupon,
  onInsertCouponSnippet,
  onChangeCouponText,
  onApplyAiCopy,
  includeCompliance,
  onToggleCompliance,
  scheduleMode,
  onChangeScheduleMode,
  scheduledAt,
  onChangeScheduledAt,
  extraTemplates,
  monthlyEvents,
  activeQuickPreset,
  presetCounts,
  syncedSituation,
  syncedEventId,
  onSelectRecommendedTarget,
  children,
}: SmartMessageAssistPanelProps) {
  const [activeSituation, setActiveSituation] = useState<AiCopySituation | null>('all_notice');
  const [activeEventId, setActiveEventId] = useState<string | null>(null);
  const [activeManualKey, setActiveManualKey] = useState<ManualBasicTemplate['key']>('greeting');
  const [tone, setTone] = useState<AiCopyTone>('friendly');
  const [activeVariantIdx, setActiveVariantIdx] = useState<number>(0);
  const [nightWarning, setNightWarning] = useState(false);
  const [couponPresets, setCouponPresets] = useState<SecretCouponPreset[]>(SECRET_COUPON_PRESETS);

  const manualTemplates = useMemo(() => getManualBasicTemplates(brandName), [brandName]);

  useEffect(() => {
    setNightWarning(isNightTimeHours());
    const syncCoupons = () => setCouponPresets(loadMergedCouponPresets());
    syncCoupons();
    window.addEventListener('storage', syncCoupons);
    window.addEventListener('gdr-custom-coupons-updated', syncCoupons);
    return () => {
      window.removeEventListener('storage', syncCoupons);
      window.removeEventListener('gdr-custom-coupons-updated', syncCoupons);
    };
  }, []);

  useEffect(() => {
    if (syncedSituation) {
      setActiveSituation(syncedSituation.situation);
      setActiveEventId(null);
      setActiveVariantIdx(0);
    }
  }, [syncedSituation]);

  useEffect(() => {
    if (syncedEventId) {
      setActiveSituation(null);
      setActiveEventId(syncedEventId.eventId);
    }
  }, [syncedEventId]);

  const visibleSituations = useMemo(
    () =>
      packVersion === 'v1'
        ? ALL_SITUATIONS.filter((item) => item.basic)
        : ALL_SITUATIONS,
    [packVersion]
  );

  const currentVariants = useMemo(() => {
    if (!activeSituation) return [];
    return generateAiMarketingCopy({
      brandName,
      situation: activeSituation,
      tone,
      couponCode: packVersion !== 'v1' ? selectedCoupon || undefined : undefined,
    });
  }, [brandName, activeSituation, tone, selectedCoupon, packVersion]);

  const handleSelectSituation = (sit: AiCopySituation) => {
    setActiveSituation(sit);
    setActiveEventId(null);
    setActiveVariantIdx(0);

    const { preset, couponCode: recommendedCoupon } = getSituationPresetMapping(sit);
    const couponForCopy =
      packVersion !== 'v1'
        ? onSelectRecommendedTarget
          ? recommendedCoupon
          : selectedCoupon || undefined
        : undefined;

    const variants = generateAiMarketingCopy({
      brandName,
      situation: sit,
      tone,
      couponCode: couponForCopy,
    });
    if (variants[0]) {
      onApplyAiCopy(variants[0]);
    }
    if (onSelectRecommendedTarget && packVersion !== 'v1') {
      onSelectRecommendedTarget(preset, recommendedCoupon);
    }
  };

  const handleSelectMonthlyEvent = (ev: MonthlyEventTemplate) => {
    setActiveSituation(null);
    setActiveEventId(ev.id);
    const { preset, couponCode: recommendedCoupon } = resolveMonthlyEventTarget(ev);
    const couponForCopy =
      packVersion !== 'v1'
        ? onSelectRecommendedTarget
          ? recommendedCoupon
          : selectedCoupon || undefined
        : undefined;

    onApplyAiCopy(formatMonthlyEventCopy(ev, tone, brandName, couponForCopy));
    if (onSelectRecommendedTarget && packVersion !== 'v1') {
      onSelectRecommendedTarget(preset, recommendedCoupon);
    }
  };

  const handleSelectTone = (nextTone: AiCopyTone) => {
    setTone(nextTone);
    if (activeEventId && monthlyEvents) {
      const ev = monthlyEvents.find((item) => item.id === activeEventId);
      if (ev) {
        onApplyAiCopy(
          formatMonthlyEventCopy(
            ev,
            nextTone,
            brandName,
            packVersion !== 'v1' ? selectedCoupon || undefined : undefined
          )
        );
        return;
      }
    }
    const targetSituation = activeSituation ?? 'all_notice';
    setActiveSituation(targetSituation);
    const variants = generateAiMarketingCopy({
      brandName,
      situation: targetSituation,
      tone: nextTone,
      couponCode: selectedCoupon || undefined,
    });
    const picked = variants[activeVariantIdx] ?? variants[0];
    if (picked) {
      onApplyAiCopy(picked);
    }
  };

  const handleSelectVariant = (idx: number) => {
    setActiveVariantIdx(idx);
    const picked = currentVariants[idx];
    if (picked) {
      onApplyAiCopy(picked);
    }
  };

  const handleCouponClick = (code: string, benefitText: string) => {
    if (onChangeCouponText) {
      if (selectedCoupon === code) {
        onChangeCouponText('');
      } else {
        onChangeCouponText(code, benefitText);
      }
      return;
    }
    if (selectedCoupon === code) {
      onSelectCoupon?.('');
      return;
    }
    onSelectCoupon?.(code);
    onInsertCouponSnippet?.(`\n🎟️ 단골 시크릿 쿠폰: [${code}] (${benefitText})`);
  };

  const handleClearCoupon = () => {
    if (onChangeCouponText) {
      onChangeCouponText('');
      return;
    }
    onSelectCoupon?.('');
  };

  const handleSelectManualTemplate = (tpl: ManualBasicTemplate) => {
    setActiveManualKey(tpl.key);
    const finalBody =
      packVersion !== 'v1' && selectedCoupon
        ? upsertCouponSnippetInText(tpl.body, selectedCoupon)
        : tpl.body;
    onApplyAiCopy({
      id: tpl.key,
      title: tpl.label,
      subject: tpl.subject,
      body: finalBody,
    });
  };

  return (
    <div className="space-y-4">
      {mode === 'manual' ? (
        /* 1번 수동 · 직접 발송 전용: 대상 조건에 영향을 주지 않는 범용 기본 문구 샘플 5종 */
        <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50/80 via-white to-indigo-50/30 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
              <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
              기본 문구 샘플 (5종)
            </span>
            <span className="text-[11px] font-medium text-slate-500">
              위에서 수동으로 선택한 고객 조건은 그대로 유지되며, 입력창에 기본 문장 뼈대만 채워집니다
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {manualTemplates.map((tpl) => {
              const isActive = activeManualKey === tpl.key;
              return (
                <button
                  key={tpl.key}
                  type="button"
                  onClick={() => handleSelectManualTemplate(tpl)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    isActive
                      ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                      : 'border-slate-200 bg-white text-slate-800 hover:border-indigo-300 hover:bg-indigo-50/60'
                  }`}
                >
                  {tpl.label}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        /* 2번 프리셋 메시지 & 모달 공용: 기본 추천 템플릿 + 말투 + 이달의 이벤트 */
        <div className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50/50 via-white to-slate-50/60 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                프리셋 추천 템플릿
              </span>
              <span className="text-[11px] font-medium text-slate-500">
                버튼을 누르면 해당 조건의 대상 손님과 맞춤 문구·쿠폰이 한 번에 세팅됩니다
              </span>
            </div>

            {packVersion !== 'v1' && (
              <div className="flex items-center gap-1 bg-white border border-indigo-100 rounded-xl p-0.5">
                <span className="text-[10.5px] font-bold text-slate-400 px-2 hidden sm:inline">
                  말투
                </span>
                {TONES.map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => handleSelectTone(t.value)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                      tone === t.value
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'text-slate-600 hover:bg-indigo-50 hover:text-indigo-700'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {visibleSituations.map((sit) => {
              const isActive = activeSituation === sit.value;
              const mappedPreset = getSituationPresetMapping(sit.value).preset;
              const countVal =
                mappedPreset && presetCounts ? presetCounts[mappedPreset] : undefined;
              return (
                <button
                  key={sit.value}
                  type="button"
                  onClick={() => handleSelectSituation(sit.value)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    isActive
                      ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                      : 'border-slate-200 bg-white text-slate-800 hover:border-indigo-300 hover:bg-indigo-50/60'
                  }`}
                >
                  <span>{sit.label}</span>
                  {typeof countVal === 'number' && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {countVal}명
                    </span>
                  )}
                </button>
              );
            })}

            {extraTemplates?.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  setActiveSituation(null);
                  setActiveEventId(null);
                  tpl.onSelect();
                }}
                className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  activeSituation === null && activeEventId === null && tpl.active
                    ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                    : 'border-slate-200 bg-white text-slate-800 hover:border-indigo-300 hover:bg-indigo-50/60'
                }`}
              >
                {tpl.label}
              </button>
            ))}
          </div>

          {packVersion !== 'v1' && currentVariants.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-indigo-100/70">
              <span className="text-[11px] font-bold text-indigo-700 mr-0.5">다른 표현:</span>
              {currentVariants.map((variant, idx) => (
                <button
                  key={variant.id}
                  type="button"
                  onClick={() => handleSelectVariant(idx)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer border ${
                    activeVariantIdx === idx
                      ? 'border-indigo-400 bg-indigo-50 text-indigo-900'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-indigo-200 hover:text-indigo-700'
                  }`}
                >
                  {idx + 1}. {variant.title}
                </button>
              ))}
            </div>
          )}

          {monthlyEvents && monthlyEvents.length > 0 && (
            <div className="pt-2.5 border-t border-indigo-100/80 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-indigo-900">
                  <Megaphone className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span>이달의 이벤트 템플릿</span>
                </div>
                <span className="text-[10.5px] font-medium text-indigo-600">
                  클릭 시 추천 대상 고객·쿠폰까지 한 번에 맞춰집니다
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {monthlyEvents.slice(0, 4).map((ev) => {
                  const active = activeEventId === ev.id;
                  const targetInfo = resolveMonthlyEventTarget(ev);
                  const isMatchedPreset =
                    Boolean(activeQuickPreset && activeQuickPreset !== 'all') &&
                    targetInfo.preset === activeQuickPreset;
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => handleSelectMonthlyEvent(ev)}
                      className={`rounded-xl border px-3 py-2 text-[11.5px] font-bold text-left transition cursor-pointer flex flex-wrap items-center gap-1.5 ${
                        active
                          ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                          : isMatchedPreset
                          ? 'border-indigo-400 bg-indigo-50/90 text-indigo-950 hover:border-indigo-500'
                          : 'border-indigo-200/80 bg-white text-indigo-900 hover:border-indigo-400 hover:bg-indigo-50/70'
                      }`}
                    >
                      <span>
                        {ev.month_label} · {ev.title}
                      </span>
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold ${
                          active
                            ? 'bg-white/20 text-white'
                            : isMatchedPreset
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {isMatchedPreset && !active ? '🎯 맞춤 · ' : '대상: '}
                        {targetInfo.presetLabel}
                        {presetCounts ? ` · ${presetCounts[targetInfo.preset]}명` : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. 메시지 본문 작성 · 자유 수정 (호출부 입력창 슬롯) */}
      <div>{children}</div>

      {/* 3. 단골 시크릿 쿠폰 코드 연결 */}
      {packVersion !== 'v1' && (
        <div className="rounded-2xl border border-purple-100 bg-purple-50/40 p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-purple-950">
              <Ticket className="w-3.5 h-3.5 text-purple-600" />
              단골 시크릿 쿠폰 코드 연결 (클릭 시 아래/본문에 자동 반영)
            </span>
            {selectedCoupon && (
              <button
                type="button"
                onClick={handleClearCoupon}
                className="text-[11px] font-bold text-slate-500 hover:text-slate-900 underline cursor-pointer"
              >
                쿠폰 선택 해제
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {couponPresets.map((preset) => {
              const active = selectedCoupon === preset.code;
              return (
                <button
                  key={preset.code}
                  type="button"
                  onClick={() => handleCouponClick(preset.code, preset.benefitText)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold border transition cursor-pointer ${
                    active
                      ? 'bg-purple-600 text-white border-purple-600 shadow-xs'
                      : 'bg-white text-purple-800 border-purple-200 hover:bg-purple-100/70'
                  }`}
                >
                  {active && <Check className="w-3 h-3" />}
                  <span>{preset.label}</span>
                  <code className="opacity-75 text-[10px]">[{preset.code}]</code>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. 발송 시점 설정 & 법적 표기 */}
      {(packVersion !== 'v1' ||
        (onToggleCompliance && includeCompliance !== undefined && channel !== 'email')) && (
        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
          {packVersion !== 'v1' && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-slate-700" />
                <span className="text-xs font-extrabold text-slate-800">발송 시점 설정</span>
              </div>
              <div className="inline-flex rounded-xl bg-white border border-slate-200 p-0.5">
                <button
                  type="button"
                  onClick={() => onChangeScheduleMode('now')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                    scheduleMode === 'now'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  즉시 발송
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onChangeScheduleMode('scheduled');
                    if (!scheduledAt) {
                      onChangeScheduledAt(getTomorrowPresetDateTime('10:30'));
                    }
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                    scheduleMode === 'scheduled'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  📅 골든타임 예약
                </button>
              </div>
            </div>
          )}

          {packVersion !== 'v1' && scheduleMode === 'scheduled' && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => onChangeScheduledAt(e.target.value)}
                className="rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-xs font-bold text-gray-800 outline-none focus:border-indigo-500"
              />
              <div className="flex flex-wrap gap-1">
                {[
                  ['10:30', '내일 오전 10:30 (오픈율 1위)'],
                  ['14:00', '내일 오후 2:00'],
                  ['18:30', '내일 퇴근길 6:30'],
                ].map(([hr, label]) => (
                  <button
                    key={hr}
                    type="button"
                    onClick={() => onChangeScheduledAt(getTomorrowPresetDateTime(hr))}
                    className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-bold text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {onToggleCompliance && includeCompliance !== undefined && channel !== 'email' && (
            <label className="inline-flex items-center gap-2 cursor-pointer select-none pt-0.5">
              <input
                type="checkbox"
                checked={includeCompliance}
                onChange={(e) => onToggleCompliance(e.target.checked)}
                className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
              />
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span className="text-[11px] font-bold text-slate-700">
                정보통신망법 준수: <code className="text-indigo-700">(광고)</code> 표기 및{' '}
                <code className="text-indigo-700">무료수신거부 080</code> 자동 부착
              </span>
            </label>
          )}

          {channel === 'email' && (
            <div className="text-[11px] font-medium text-slate-500">
              ※ 이메일 하단에 1초 수신거부 안내 링크가 자동으로 포함됩니다.
            </div>
          )}

          {nightWarning && scheduleMode === 'now' && channel !== 'email' && packVersion !== 'v1' && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11px] font-bold text-amber-900">
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                현재 야간 시간대(21:00~08:00)입니다. 광고성 문자·친구톡은 야간 발송이 제한되므로{' '}
                <button
                  type="button"
                  onClick={() => {
                    onChangeScheduleMode('scheduled');
                    onChangeScheduledAt(getTomorrowPresetDateTime('10:30'));
                  }}
                  className="underline text-indigo-700 cursor-pointer"
                >
                  내일 오전 10:30 골든타임 예약 발송
                </button>
                을 권장합니다.
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

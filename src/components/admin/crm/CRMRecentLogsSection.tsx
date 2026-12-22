'use client';

import React from 'react';
import { CalendarClock, History } from 'lucide-react';
import { CrmLogItem } from '@/components/admin/crm/crm-intelligence';

interface CRMRecentLogsSectionProps {
  crmLogs: CrmLogItem[];
}

export function CRMRecentLogsSection({ crmLogs }: CRMRecentLogsSectionProps) {
  if (crmLogs.length === 0) return null;

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
        <div className="flex items-center gap-2">
          <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[10px] font-extrabold text-white">
            STEP 4
          </span>
          <History className="w-4 h-4 text-slate-600" />
          <h3 className="text-xs sm:text-sm font-black text-slate-900">
            최근 발송 내역 (카카오톡 · 문자 · 이메일 · 자동발송 통합 {crmLogs.length}건)
          </h3>
        </div>
        <span className="text-[11px] font-medium text-slate-500">
          최근 발송된 최대 9건의 기록을 바로 확인할 수 있습니다
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {crmLogs.slice(0, 9).map((log) => {
          const ch = log.channel || 'sms';
          const channelLabel =
            ch === 'kakao'
              ? '카톡'
              : ch === 'email'
              ? '이메일'
              : ch === 'automation'
              ? '자동발송'
              : '문자';

          const channelClass =
            ch === 'kakao'
              ? 'bg-[#FEE500]/70 text-[#3C1E1E]'
              : ch === 'email'
              ? 'bg-blue-100 text-blue-800'
              : ch === 'automation'
              ? 'bg-indigo-100 text-indigo-800'
              : 'bg-slate-200 text-slate-800';

          return (
            <div
              key={log.id}
              className="rounded-xl border border-slate-200 bg-white p-3.5 flex flex-col justify-between gap-2 shadow-2xs"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-gray-900 truncate">
                    {log.segment_name}
                  </span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${channelClass}`}>
                    {channelLabel} · {log.recipient_count}명
                  </span>
                </div>

                {(log.coupon_code || log.scheduled_at) && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {log.coupon_code && (
                      <span className="rounded bg-purple-50 border border-purple-200 px-1.5 py-0.5 text-[10px] font-bold text-purple-700">
                        🎟️ {log.coupon_code}
                      </span>
                    )}
                    {log.scheduled_at && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700">
                        <CalendarClock className="w-3 h-3" />
                        예약: {log.scheduled_at.replace('T', ' ')}
                      </span>
                    )}
                  </div>
                )}

                <p className="text-xs text-gray-600 line-clamp-2 leading-relaxed">
                  {log.message}
                </p>
              </div>

              <div className="flex items-center justify-between text-[11px] text-gray-400 border-t border-slate-100 pt-2">
                <span>{log.created_at ? log.created_at.slice(0, 16).replace('T', ' ') : ''}</span>
                <span
                  className={
                    log.is_simulation
                      ? 'text-amber-600 font-semibold'
                      : 'text-emerald-600 font-semibold'
                  }
                >
                  {log.is_simulation ? '체험 시뮬레이션' : '실전 발송'}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

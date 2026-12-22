'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  ShoppingBag,
  Megaphone,
  MessageSquareText,
  BarChart3,
  PlugZap,
  ExternalLink,
  Store,
  Users,
  CalendarHeart,
  Lock,
  Puzzle,
} from 'lucide-react';
import { GdrWalletBanner } from '@/components/admin/GdrWalletBanner';
import { AdminDataProvider, useAdminData } from '@/components/admin/AdminDataProvider';
import { formatCrmPackBadgeLabel } from '@/lib/crm-pack-sync';

const NAV_ITEMS = [
  { href: '/admin01', label: '종합 대시보드', icon: LayoutDashboard },
  { href: '/admin01/orders', label: '주문 · 결제 관리', icon: ShoppingBag },
  { href: '/admin01/popups', label: '팝업 관리', icon: Megaphone },
  { href: '/admin01/board', label: '커뮤니티 · 댓글 관리', icon: MessageSquareText },
  { href: '/admin01/stats', label: '통계 리포트', icon: BarChart3 },
  { href: '/admin01/settings', label: '내 API 키 설정', icon: PlugZap },
];

const CRM_PACK_ITEMS = [
  { href: '/admin01/crm', label: '고객관리 (CRM)', icon: Users, showVersion: true },
  { href: '/admin01/coaching', label: '이벤트 · 마케팅 뉴스', icon: CalendarHeart, showVersion: false },
];

function AdminSidebarNav() {
  const pathname = usePathname();
  const { wallet, walletLoading, forcePreviewLock } = useAdminData();
  const isUnlocked = (wallet ? Boolean(wallet.isUnlocked) : true) && !forcePreviewLock;
  const packVer = formatCrmPackBadgeLabel(wallet?.store?.cohort);

  return (
    <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-1 lg:flex-col lg:space-y-1 lg:overflow-y-auto lg:px-4 lg:py-2">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive =
          item.href === '/admin01'
            ? pathname === '/admin01'
            : pathname.startsWith(item.href);

        return (
          <Link
            key={item.href}
            href={item.href}
            className={`flex shrink-0 items-center gap-3 rounded-xl px-3.5 py-3 text-xs font-bold transition sm:text-sm ${
              isActive
                ? 'bg-emerald-500 text-white shadow-md'
                : 'text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="truncate">{item.label}</span>
          </Link>
        );
      })}

      {/* 기본 탑재된 가두리 CRM 팩 플러그인 영역 */}
      <div className="hidden pt-4 pb-1.5 px-2 lg:block">
        <div className="mb-2 border-t border-white/10" />
        <p className="flex items-center gap-1.5 text-[10px] font-extrabold tracking-wide text-amber-300/90 uppercase">
          <Puzzle className="h-3 w-3 shrink-0" />
          CRM 팩 플러그인
        </p>
      </div>

      {CRM_PACK_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = pathname.startsWith(item.href);

        return (
          <Link
            key={item.href}
            href={item.href}
            className={`flex shrink-0 items-center justify-between gap-2 rounded-xl px-3.5 py-3 text-xs font-bold transition sm:text-sm ${
              isActive
                ? isUnlocked
                  ? 'bg-indigo-600 text-white shadow-md'
                  : 'bg-slate-800 text-slate-200 ring-1 ring-rose-400/50'
                : isUnlocked
                ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
            }`}
          >
            <span className="flex min-w-0 items-center gap-3">
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </span>

            {!walletLoading && !isUnlocked ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-extrabold text-rose-300">
                <Lock className="h-2.5 w-2.5" />
                잠김
              </span>
            ) : !walletLoading && isUnlocked && item.showVersion ? (
              <span
                className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                  isActive
                    ? 'bg-white/20 text-white'
                    : 'bg-emerald-500/20 text-emerald-300'
                }`}
              >
                {packVer}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <AdminDataProvider>
      <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row">
        {/* 좌측 사이드바 (스크롤해도 항상 고정 노출) */}
        <aside className="flex w-full flex-col border-b border-slate-200 bg-slate-900 text-white lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r">
          <div className="flex items-center justify-between px-6 pt-5 pb-4">
            <Link href="/admin01" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500 font-black text-white">
                G
              </div>
              <div>
                <span className="block text-sm font-extrabold tracking-tight">
                  스토어 관리자실
                </span>
                <span className="text-[11px] text-slate-400">내 자사몰 스토어 운영실</span>
              </div>
            </Link>

            <div className="flex items-center gap-1.5 lg:hidden">
              <Link
                href="/"
                className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-extrabold text-slate-950 shadow-sm"
              >
                <Store className="h-3.5 w-3.5" /> 내 쇼핑몰
              </Link>
            </div>
          </div>

          {/* 상단 바로가기 버튼 (눈높이 상단 배치 — 스크롤 불필요 & 하단 N 배지 겹침 방지) */}
          <div className="hidden px-4 pb-3 lg:block">
            <Link
              href="/"
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-400/30 bg-amber-400/15 py-2.5 px-3 text-xs font-extrabold text-amber-300 shadow-sm transition hover:bg-amber-400 hover:text-slate-950"
            >
              <Store className="h-4 w-4 shrink-0" />
              <span>내 쇼핑몰 바로가기</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-80" />
            </Link>
          </div>

          <div className="mx-4 mb-2 hidden border-t border-white/10 lg:block" />

          <AdminSidebarNav />
        </aside>

        {/* 우측 본문 영역 */}
        <main className="min-w-0 flex-1 p-4 sm:p-8">
          <GdrWalletBanner />
          {children}
        </main>
      </div>
    </AdminDataProvider>
  );
}

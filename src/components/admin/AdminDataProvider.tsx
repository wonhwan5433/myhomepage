'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  BoardPostItem,
  CrmLogRecord,
  CustomerProfile,
  EnvStatusSummary,
  GdrWalletSummary,
  OrderRecord,
  PopupItem,
} from '@/types/store';
import { subscribeGdrWalletUpdates } from '@/lib/crm-pack-sync';
import { hydrateCrmCopyVault } from '@/components/admin/crm/crm-intelligence';

export interface AdminDashboardSnapshot {
  mode: 'preview' | 'live';
  dbWarning?: string;
  customers: CustomerProfile[];
  orders: OrderRecord[];
  crmLogs: CrmLogRecord[];
  popups?: PopupItem[];
  boardPosts?: BoardPostItem[];
  envStatus: EnvStatusSummary;
  brandName: string;
  primaryColor?: string;
}

export interface WalletWithBrand extends GdrWalletSummary {
  storeKey?: string;
  brandName?: string;
}

interface AdminDataContextValue {
  wallet: WalletWithBrand | null;
  dashboard: AdminDashboardSnapshot | null;
  walletLoading: boolean;
  dashboardLoading: boolean;
  forcePreviewLock: boolean;
  togglePreviewLock: () => void;
  refreshWallet: () => Promise<WalletWithBrand | null>;
  refreshDashboard: () => Promise<AdminDashboardSnapshot | null>;
}

const AdminDataContext = createContext<AdminDataContextValue | null>(null);

export function AdminDataProvider({ children }: { children: React.ReactNode }) {
  const [wallet, setWallet] = useState<WalletWithBrand | null>(null);
  const [dashboard, setDashboard] = useState<AdminDashboardSnapshot | null>(null);
  const [walletLoading, setWalletLoading] = useState(true);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [forcePreviewLock, setForcePreviewLock] = useState(false);

  const walletReqSeqRef = useRef(0);
  const lastWalletSigRef = useRef<string>('');
  const dashboardInflightRef = useRef<Promise<AdminDashboardSnapshot | null> | null>(null);

  const refreshWallet = useCallback(async () => {
    const seq = ++walletReqSeqRef.current;
    try {
      const r = await fetch(`/api/gdr/wallet?t=${Date.now()}`, { cache: 'no-store' });
      const d = (await r.json()) as WalletWithBrand;
      if (seq === walletReqSeqRef.current) {
        hydrateCrmCopyVault(d?.isUnlocked ? d?.crmCopyVault ?? null : null);
        const nextSig = JSON.stringify({
          connected: d?.connected,
          unlocked: d?.isUnlocked,
          state: d?.membershipState,
          key: d?.storeKey,
          code: d?.store?.store_code,
          cohort: d?.store?.cohort,
          status: d?.store?.status,
          start: d?.store?.start_date,
          end: d?.store?.end_date,
          days: d?.store?.days_remaining,
          credits: d?.store?.sms_credits,
          eventsLen: d?.monthlyEvents?.length ?? 0,
          postsLen: d?.marketingPosts?.length ?? 0,
          vault: Boolean(d?.crmCopyVault?.unlocked),
        });
        if (nextSig !== lastWalletSigRef.current) {
          lastWalletSigRef.current = nextSig;
          setWallet(d);
        }
      }
      return d;
    } catch {
      return null;
    } finally {
      if (seq === walletReqSeqRef.current) {
        setWalletLoading(false);
      }
    }
  }, []);

  const refreshDashboard = useCallback(async () => {
    if (dashboardInflightRef.current) return dashboardInflightRef.current;
    const p = fetch('/api/dashboard')
      .then((r) => r.json())
      .then((d: AdminDashboardSnapshot) => {
        setDashboard(d);
        return d;
      })
      .catch(() => null)
      .finally(() => {
        dashboardInflightRef.current = null;
        setDashboardLoading(false);
      });
    dashboardInflightRef.current = p;
    return p;
  }, []);

  const togglePreviewLock = useCallback(() => {
    setForcePreviewLock((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        if (next) {
          sessionStorage.setItem('gdr_preview_force_lock', '1');
        } else {
          sessionStorage.removeItem('gdr_preview_force_lock');
        }
        window.dispatchEvent(new Event('gdr-preview-lock-change'));
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setForcePreviewLock(sessionStorage.getItem('gdr_preview_force_lock') === '1');
    }
    refreshWallet();
    refreshDashboard();

    const onLockChange = () => {
      setForcePreviewLock(sessionStorage.getItem('gdr_preview_force_lock') === '1');
    };
    const unsubscribeWallet = subscribeGdrWalletUpdates(refreshWallet);
    window.addEventListener('gdr-preview-lock-change', onLockChange);
    return () => {
      window.removeEventListener('gdr-preview-lock-change', onLockChange);
      unsubscribeWallet();
    };
  }, [refreshWallet, refreshDashboard]);

  return (
    <AdminDataContext.Provider
      value={{
        wallet,
        dashboard,
        walletLoading,
        dashboardLoading,
        forcePreviewLock,
        togglePreviewLock,
        refreshWallet,
        refreshDashboard,
      }}
    >
      {children}
    </AdminDataContext.Provider>
  );
}

export function useAdminData() {
  const ctx = useContext(AdminDataContext);
  if (!ctx) {
    throw new Error('useAdminData must be used inside AdminDataProvider');
  }
  return ctx;
}

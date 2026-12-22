export type CrmPackTier = 'v1' | 'v2';

export const GDR_WALLET_REFRESH_EVENT = 'gdr-wallet-refresh';
export const GDR_WALLET_SYNC_CHANNEL = 'gdr-wallet-sync';
export const GDR_WALLET_UPDATED_STORAGE_KEY = 'gdr_super_admin_updated_at';

const REMOTE_SYNC_POLL_INTERVAL_MS = 4000;

export function resolveCrmPackTier(cohort?: string | null): CrmPackTier {
  return cohort?.toLowerCase().includes('v2') ? 'v2' : 'v1';
}

export function formatCrmPackBadgeLabel(cohort?: string | null): 'v1.0' | 'v2.0 Pro' {
  return resolveCrmPackTier(cohort) === 'v1' ? 'v1.0' : 'v2.0 Pro';
}

export function normalizeCrmPackCohort(
  cohort?: string | null
): 'CRM Pack v1.0' | 'CRM Pack v2.0 Pro' {
  return resolveCrmPackTier(cohort) === 'v1' ? 'CRM Pack v1.0' : 'CRM Pack v2.0 Pro';
}

export function notifyGdrWalletUpdated(): void {
  if (typeof window === 'undefined') return;
  const ts = String(Date.now());

  try {
    window.dispatchEvent(new Event(GDR_WALLET_REFRESH_EVENT));
  } catch {}

  try {
    localStorage.setItem(GDR_WALLET_UPDATED_STORAGE_KEY, ts);
  } catch {}

  try {
    const bc = new BroadcastChannel(GDR_WALLET_SYNC_CHANNEL);
    bc.postMessage({ updatedAt: ts });
    bc.close();
  } catch {}
}

export function subscribeGdrWalletUpdates(onUpdate: () => void): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleStorage = (e: StorageEvent) => {
    if (e.key === GDR_WALLET_UPDATED_STORAGE_KEY) {
      onUpdate();
    }
  };

  const handleVisibility = () => {
    if (document.visibilityState === 'visible') {
      onUpdate();
    }
  };

  let bc: BroadcastChannel | null = null;
  try {
    bc = new BroadcastChannel(GDR_WALLET_SYNC_CHANNEL);
    bc.onmessage = () => {
      onUpdate();
    };
  } catch {}

  // 원격지(다른 PC/지역)에서 접속한 사용자도 수퍼관리자의 승인/차단/버전 변경을 새로고침 없이 자동 수신
  const pollTimer = window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      onUpdate();
    }
  }, REMOTE_SYNC_POLL_INTERVAL_MS);

  window.addEventListener(GDR_WALLET_REFRESH_EVENT, onUpdate);
  window.addEventListener('storage', handleStorage);
  window.addEventListener('focus', onUpdate);
  document.addEventListener('visibilitychange', handleVisibility);

  return () => {
    window.clearInterval(pollTimer);
    window.removeEventListener(GDR_WALLET_REFRESH_EVENT, onUpdate);
    window.removeEventListener('storage', handleStorage);
    window.removeEventListener('focus', onUpdate);
    document.removeEventListener('visibilitychange', handleVisibility);
    if (bc) {
      try {
        bc.close();
      } catch {}
    }
  };
}

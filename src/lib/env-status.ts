import fs from 'fs';
import path from 'path';
import { EnvKeysConfig, EnvStatusSummary } from '@/types/store';

const ENV_FILE_PATH = path.join(process.cwd(), '.env.local');

const EMPTY_KEYS: Required<EnvKeysConfig> = {
  NEXT_PUBLIC_SUPABASE_URL: '',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: '',
  SUPABASE_SERVICE_ROLE_KEY: '',
  NEXT_PUBLIC_TOSS_CLIENT_KEY: '',
  TOSS_SECRET_KEY: '',
  SOLAPI_API_KEY: '',
  SOLAPI_API_SECRET: '',
  SOLAPI_SENDER_PHONE: '',
  RESEND_API_KEY: '',
  RESEND_FROM_EMAIL: '',
};

let cachedEnvMtime = -1;
let cachedEnvMap: Partial<EnvKeysConfig> & Record<string, string> = {};

export function invalidateDotEnvCache(): void {
  cachedEnvMtime = -1;
  cachedEnvMap = {};
}

export function parseDotEnvFile(): Partial<EnvKeysConfig> & Record<string, string> {
  try {
    if (!fs.existsSync(ENV_FILE_PATH)) {
      cachedEnvMtime = -1;
      cachedEnvMap = {};
      return {};
    }
    const stat = fs.statSync(ENV_FILE_PATH);
    if (stat.mtimeMs === cachedEnvMtime) {
      return cachedEnvMap;
    }
    const raw = fs.readFileSync(ENV_FILE_PATH, 'utf-8');
    const result: Record<string, string> = {};
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx === -1) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      result[key] = val;
    }
    cachedEnvMtime = stat.mtimeMs;
    cachedEnvMap = result as Partial<EnvKeysConfig> & Record<string, string>;
    return cachedEnvMap;
  } catch {
    return {};
  }
}

export function getEffectiveEnvKeys(): EnvKeysConfig {
  const fileVars = parseDotEnvFile();
  return {
    NEXT_PUBLIC_SUPABASE_URL:
      fileVars.NEXT_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '',
    NEXT_PUBLIC_SUPABASE_ANON_KEY:
      fileVars.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '',
    SUPABASE_SERVICE_ROLE_KEY:
      fileVars.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
    NEXT_PUBLIC_TOSS_CLIENT_KEY:
      fileVars.NEXT_PUBLIC_TOSS_CLIENT_KEY ?? process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY ?? '',
    TOSS_SECRET_KEY: fileVars.TOSS_SECRET_KEY ?? process.env.TOSS_SECRET_KEY ?? '',
    SOLAPI_API_KEY: fileVars.SOLAPI_API_KEY ?? process.env.SOLAPI_API_KEY ?? '',
    SOLAPI_API_SECRET: fileVars.SOLAPI_API_SECRET ?? process.env.SOLAPI_API_SECRET ?? '',
    SOLAPI_SENDER_PHONE: fileVars.SOLAPI_SENDER_PHONE ?? process.env.SOLAPI_SENDER_PHONE ?? '',
    RESEND_API_KEY: fileVars.RESEND_API_KEY ?? process.env.RESEND_API_KEY ?? '',
    RESEND_FROM_EMAIL: fileVars.RESEND_FROM_EMAIL ?? process.env.RESEND_FROM_EMAIL ?? '',
  };
}

function maskValue(val: string): string {
  if (!val) return '';
  if (val.length <= 10) return val.slice(0, 3) + '****';
  return val.slice(0, 8) + '••••••••' + val.slice(-4);
}

export function isMaskedPlaceholder(val?: string): boolean {
  if (!val) return false;
  return val.includes('••••') || val.includes('****');
}

export function maskSecretEnvKeys(keys: EnvKeysConfig): EnvKeysConfig {
  return {
    ...keys,
    SUPABASE_SERVICE_ROLE_KEY: maskValue(keys.SUPABASE_SERVICE_ROLE_KEY),
    TOSS_SECRET_KEY: maskValue(keys.TOSS_SECRET_KEY),
    SOLAPI_API_SECRET: maskValue(keys.SOLAPI_API_SECRET),
    RESEND_API_KEY: maskValue(keys.RESEND_API_KEY || ''),
  };
}

export function getEnvStatusSummary(): EnvStatusSummary {
  const keys = getEffectiveEnvKeys();

  const supabaseConnected = Boolean(
    keys.NEXT_PUBLIC_SUPABASE_URL.startsWith('http') &&
      keys.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
      keys.SUPABASE_SERVICE_ROLE_KEY
  );

  const tossConnected = Boolean(keys.NEXT_PUBLIC_TOSS_CLIENT_KEY && keys.TOSS_SECRET_KEY);

  const solapiConnected = Boolean(
    keys.SOLAPI_API_KEY && keys.SOLAPI_API_SECRET && keys.SOLAPI_SENDER_PHONE
  );

  const resendConnected = Boolean(keys.RESEND_API_KEY);

  let tossMode: 'none' | 'test' | 'live' = 'none';
  if (tossConnected) {
    tossMode = keys.NEXT_PUBLIC_TOSS_CLIENT_KEY.startsWith('live_') ? 'live' : 'test';
  }

  const maskedKeys = (Object.keys(EMPTY_KEYS) as (keyof EnvKeysConfig)[]).reduce(
    (acc, k) => {
      acc[k] = maskValue(keys[k] || '');
      return acc;
    },
    {} as Record<keyof EnvKeysConfig, string>
  );

  return {
    supabaseConnected,
    tossConnected,
    solapiConnected,
    resendConnected,
    allConnected: supabaseConnected && tossConnected && solapiConnected,
    tossMode,
    maskedKeys,
  };
}

export function writeEnvLocalFile(newKeys: Partial<EnvKeysConfig>): EnvKeysConfig {
  const rawExisting = parseDotEnvFile() as Record<string, string>;
  const existingGdrKey = rawExisting.GDR_STORE_KEY || process.env.GDR_STORE_KEY || '';
  const existingGdrHubUrl = rawExisting.GDR_HUB_URL || process.env.GDR_HUB_URL || '';
  const existingSuperPw =
    rawExisting.GDR_SUPER_ADMIN_PASSWORD || process.env.GDR_SUPER_ADMIN_PASSWORD || '';
  const existingStoreAdminPw =
    rawExisting.STORE_ADMIN_PASSWORD || process.env.STORE_ADMIN_PASSWORD || '';

  const current = getEffectiveEnvKeys();
  const merged: EnvKeysConfig = { ...current };

  for (const k of Object.keys(EMPTY_KEYS) as (keyof EnvKeysConfig)[]) {
    if (typeof newKeys[k] === 'string') {
      const incomingVal = newKeys[k]!.trim();
      // 마스킹된 플레이스홀더(••••, ****)가 그대로 전달된 경우 기존 실전 키 보존
      if (isMaskedPlaceholder(incomingVal) && current[k]) {
        merged[k] = current[k];
      } else {
        merged[k] = incomingVal;
      }
    }
  }

  const lines = [
    '# ====================================================================',
    '# [My Gadoory] 턴키 자사몰 + 고객 DB + 문자 CRM 실전 시동 키 (.env.local)',
    `# 생성/업데이트 일시: ${new Date().toISOString()}`,
    '# ====================================================================',
    '',
  ];

  if (existingGdrKey) {
    lines.push('# 0. GDR 가두리 본진 통합 연동 키 (단골 DB + 문자·카톡 CRM 자동 연결)');
    lines.push(`GDR_HUB_URL=${existingGdrHubUrl || 'https://my-gadoory.vercel.app'}`);
    lines.push(`GDR_STORE_KEY=${existingGdrKey}`);
    lines.push('');
  }

  if (existingSuperPw) {
    lines.push(`GDR_SUPER_ADMIN_PASSWORD=${existingSuperPw}`);
    lines.push('');
  }

  if (existingStoreAdminPw) {
    lines.push(`STORE_ADMIN_PASSWORD=${existingStoreAdminPw}`);
    lines.push('');
  }

  lines.push(
    '# 1. Supabase (내 고객 장부 금고)',
    `NEXT_PUBLIC_SUPABASE_URL=${merged.NEXT_PUBLIC_SUPABASE_URL}`,
    `NEXT_PUBLIC_SUPABASE_ANON_KEY=${merged.NEXT_PUBLIC_SUPABASE_ANON_KEY}`,
    `SUPABASE_SERVICE_ROLE_KEY=${merged.SUPABASE_SERVICE_ROLE_KEY}`,
    '',
    '# 2. 토스페이먼츠 (카드/간편결제 계산대)',
    `NEXT_PUBLIC_TOSS_CLIENT_KEY=${merged.NEXT_PUBLIC_TOSS_CLIENT_KEY}`,
    `TOSS_SECRET_KEY=${merged.TOSS_SECRET_KEY}`,
    '',
    '# 3. 솔라피 Solapi (단골 문자 CRM 발송기)',
    `SOLAPI_API_KEY=${merged.SOLAPI_API_KEY}`,
    `SOLAPI_API_SECRET=${merged.SOLAPI_API_SECRET}`,
    `SOLAPI_SENDER_PHONE=${merged.SOLAPI_SENDER_PHONE.replace(/[^0-9]/g, '')}`,
    '',
    '# 4. 리센드 Resend (이메일 CRM 발송기)',
    `RESEND_API_KEY=${merged.RESEND_API_KEY || ''}`,
    `RESEND_FROM_EMAIL=${merged.RESEND_FROM_EMAIL || ''}`,
    ''
  );

  const content = lines.join('\n');

  try {
    fs.writeFileSync(ENV_FILE_PATH, content, 'utf-8');
    cachedEnvMtime = -1;
  } catch (e) {
    console.warn('[writeEnvLocalFile] Read-only filesystem skipped:', e);
  }
  return merged;
}


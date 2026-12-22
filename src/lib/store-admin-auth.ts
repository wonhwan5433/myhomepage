import fs from 'fs';
import path from 'path';
import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import {
  getEffectiveEnvKeys,
  getEnvStatusSummary,
  invalidateDotEnvCache,
  parseDotEnvFile,
} from '@/lib/env-status';
import { getGdrWalletSummary } from '@/lib/data-engine';
import { validatePassword } from '@/lib/password-policy';

export const STORE_ADMIN_SESSION_COOKIE = 'gdr_store_admin_session';
export const STORE_ADMIN_LOCKED_COOKIE = 'gdr_store_admin_locked';
const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_WINDOW_MS = 5 * 60 * 1000;
const failedAdminAttempts = new Map<string, { count: number; lockUntil: number }>();

const ENV_LOCAL_PATH = path.join(process.cwd(), '.env.local');
const HUB_MARKER_PATH = path.join(process.cwd(), 'src', 'data', 'mock-gdr-hub.json');
const ADMIN01_DIR_PATH = path.join(process.cwd(), 'src', 'app', 'admin01');

export type StoreAdminAuthMethod =
  | 'password'
  | 'supabase-owner'
  | 'platform-sso'
  | 'store-key'
  | 'open-access';

export interface StoreAdminSessionPayload {
  role: 'store_admin';
  authMethod: StoreAdminAuthMethod;
  email?: string;
  storeKey?: string;
  pwdStamp: string;
  exp: number;
}

export interface StoreAdminVerifyResult {
  authenticated: boolean;
  authMethod?: StoreAdminAuthMethod;
  email?: string;
  storeKey?: string;
  shouldSetCookie?: boolean;
  freshToken?: string;
}

export function isHubWorkspace(): boolean {
  return (
    fs.existsSync(HUB_MARKER_PATH) ||
    fs.existsSync(path.join(process.cwd(), 'src', 'app', 'admin1234')) ||
    fs.existsSync(path.join(process.cwd(), '.next', 'server', 'app', 'admin1234'))
  );
}

function isStandaloneCrmPackLab(): boolean {
  return !isHubWorkspace() && !fs.existsSync(ADMIN01_DIR_PATH);
}

function isServerlessReadOnly(): boolean {
  return Boolean(process.env.VERCEL) || process.cwd().startsWith('/var/task');
}

function resolveCrmPackTierLocal(cohort?: string | null): 'v1' | 'v2' {
  return cohort?.toLowerCase().includes('v2') ? 'v2' : 'v1';
}

export function getClientIpFromRequest(req: Request): string {
  const xff = req.headers.get('x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0]?.trim();
    if (first) return first;
  }
  return req.headers.get('x-real-ip')?.trim() || '127.0.0.1';
}

function getAdminLockoutMessage(ip: string): string | null {
  const entry = failedAdminAttempts.get(ip);
  if (!entry) return null;
  if (entry.lockUntil > Date.now()) {
    return '비밀번호 5회 연속 오류로 5분간 잠금되었습니다. 잠시 후 다시 시도해 주세요.';
  }
  if (entry.lockUntil > 0 && entry.lockUntil <= Date.now()) {
    failedAdminAttempts.delete(ip);
  }
  return null;
}

function recordAdminFailedAttempt(ip: string): string | null {
  if (failedAdminAttempts.size > 2000) {
    const now = Date.now();
    for (const [k, v] of failedAdminAttempts.entries()) {
      if (v.lockUntil > 0 && v.lockUntil <= now) failedAdminAttempts.delete(k);
    }
  }
  const prev = failedAdminAttempts.get(ip) || { count: 0, lockUntil: 0 };
  const nextCount = prev.count + 1;
  if (nextCount >= MAX_FAILED_ATTEMPTS) {
    failedAdminAttempts.set(ip, { count: nextCount, lockUntil: Date.now() + LOCKOUT_WINDOW_MS });
    return '비밀번호 5회 연속 오류로 5분간 잠금되었습니다. 잠시 후 다시 시도해 주세요.';
  }
  failedAdminAttempts.set(ip, { count: nextCount, lockUntil: 0 });
  return null;
}

function clearAdminFailedAttempt(ip: string): void {
  failedAdminAttempts.delete(ip);
}

export function isLocalhostRequest(request: Request): boolean {
  if (process.env.VERCEL) return false;
  const host = (request.headers.get('x-forwarded-host') || request.headers.get('host') || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  return /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
}

export function getConfiguredGdrStoreKey(): string {
  const fileVars = parseDotEnvFile() as Record<string, string>;
  return (fileVars.GDR_STORE_KEY || process.env.GDR_STORE_KEY || '').trim();
}

export function getConfiguredStoreAdminPassword(): string {
  const fileVars = parseDotEnvFile() as Record<string, string>;
  const explicit = (
    fileVars.STORE_ADMIN_PASSWORD ||
    process.env.STORE_ADMIN_PASSWORD ||
    ''
  ).trim();
  if (explicit) return explicit;
  if (isHubWorkspace()) {
    return (
      fileVars.GDR_SUPER_ADMIN_PASSWORD ||
      process.env.GDR_SUPER_ADMIN_PASSWORD ||
      ''
    ).trim();
  }
  return '';
}

export function hasConfiguredStoreAdminPassword(): boolean {
  return Boolean(getConfiguredStoreAdminPassword());
}

export function computePasswordStamp(rawSecret?: string | null): string {
  if (!rawSecret) return 'unset';
  return crypto.createHash('sha256').update(rawSecret).digest('hex').slice(0, 16);
}

function getStoreAdminAuthSecret(): string {
  const keys = getEffectiveEnvKeys();
  const base =
    keys.SUPABASE_SERVICE_ROLE_KEY ||
    getConfiguredGdrStoreKey() ||
    process.env.GDR_SUPER_ADMIN_PASSWORD ||
    getConfiguredStoreAdminPassword() ||
    'gadoory-store-admin-default-secret-v1';
  return crypto.createHash('sha256').update(`gdr-store-admin:${base}`).digest('hex');
}

function signHmacPayload(encoded: string): string {
  return crypto
    .createHmac('sha256', getStoreAdminAuthSecret())
    .update(encoded)
    .digest('base64url');
}

export function hashStoreAdminPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyStoreAdminPasswordValue(inputPlain: string, configuredVal?: string | null): boolean {
  if (!inputPlain || !configuredVal) return false;
  if (configuredVal.startsWith('scrypt$')) {
    const parts = configuredVal.split('$');
    if (parts.length !== 3) return false;
    const [, salt, expectedHex] = parts;
    if (!salt || !expectedHex) return false;
    try {
      const derived = crypto.scryptSync(inputPlain, salt, 64);
      const expected = Buffer.from(expectedHex, 'hex');
      if (derived.length !== expected.length) return false;
      return crypto.timingSafeEqual(derived, expected);
    } catch {
      return false;
    }
  }
  try {
    const a = Buffer.from(inputPlain, 'utf-8');
    const b = Buffer.from(configuredVal, 'utf-8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function saveStoreAdminPasswordToEnvLocal(hashedPassword: string): {
  saved: boolean;
  error?: string;
} {
  if (isServerlessReadOnly()) {
    return {
      saved: false,
      error:
        'Vercel 서버리스 환경에서는 .env.local 파일을 직접 쓸 수 없습니다. 아래 STORE_ADMIN_PASSWORD 값을 Vercel Environment Variables에 등록해 주세요.',
    };
  }

  try {
    let lines: string[] = [];
    if (fs.existsSync(ENV_LOCAL_PATH)) {
      lines = fs.readFileSync(ENV_LOCAL_PATH, 'utf-8').split(/\r?\n/);
    } else {
      lines = [
        '# ====================================================================',
        '# [My Gadoory] 내 자사몰 직접 연결 API 키 & 관리자 인증 설정 (.env.local)',
        '# ====================================================================',
        '',
      ];
    }

    let replaced = false;
    const updatedLines = lines.map((line) => {
      if (/^\s*STORE_ADMIN_PASSWORD\s*=/.test(line)) {
        replaced = true;
        return `STORE_ADMIN_PASSWORD=${hashedPassword}`;
      }
      return line;
    });

    if (!replaced) {
      if (updatedLines.length > 0 && updatedLines[updatedLines.length - 1].trim() !== '') {
        updatedLines.push('');
      }
      updatedLines.push('# 스토어 관리자실(/admin01) 로그인 비밀번호');
      updatedLines.push(`STORE_ADMIN_PASSWORD=${hashedPassword}`);
      updatedLines.push('');
    }

    fs.writeFileSync(ENV_LOCAL_PATH, updatedLines.join('\n'), 'utf-8');
    process.env.STORE_ADMIN_PASSWORD = hashedPassword;
    invalidateDotEnvCache();
    return { saved: true };
  } catch (err) {
    console.warn('[saveStoreAdminPasswordToEnvLocal] failed:', err);
    return {
      saved: false,
      error: '.env.local 파일에 비밀번호를 저장하지 못했습니다.',
    };
  }
}

export function extractCookieValueFromHeader(
  cookieHeader: string | null,
  name: string
): string | null {
  if (!cookieHeader) return null;
  const prefix = `${name}=`;
  for (const part of cookieHeader.split(';')) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return null;
}

export function createStoreAdminSessionToken(params: {
  authMethod: StoreAdminAuthMethod;
  email?: string;
  storeKey?: string;
  stampBasis?: string;
}): string {
  const payload: StoreAdminSessionPayload = {
    role: 'store_admin',
    authMethod: params.authMethod,
    email: params.email || '',
    storeKey: params.storeKey || '',
    pwdStamp: params.stampBasis
      ? computePasswordStamp(params.stampBasis)
      : computePasswordStamp(getConfiguredStoreAdminPassword()),
    exp: Date.now() + SESSION_MAX_AGE_SECONDS * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = signHmacPayload(encoded);
  return `${encoded}.${sig}`;
}

export function verifyStoreAdminSessionToken(token?: string | null): StoreAdminSessionPayload | null {
  if (!token) return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!encoded || !sig) return null;

  const expectedSig = signHmacPayload(encoded);
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf-8')
    ) as StoreAdminSessionPayload;

    if (parsed?.role !== 'store_admin' || !parsed?.exp || Date.now() > parsed.exp) {
      return null;
    }

    if (parsed.authMethod === 'password') {
      const configured = getConfiguredStoreAdminPassword();
      if (!configured || parsed.pwdStamp !== computePasswordStamp(configured)) {
        return null;
      }
    } else if (parsed.authMethod === 'store-key') {
      const storeKey = getConfiguredGdrStoreKey();
      if (
        !storeKey ||
        storeKey.length < 12 ||
        parsed.pwdStamp !== computePasswordStamp(storeKey)
      ) {
        return null;
      }
    }

    return parsed;
  } catch {
    return null;
  }
}

export function getStoreAdminSessionCookieOptions(rememberMe = true) {
  return {
    name: STORE_ADMIN_SESSION_COOKIE,
    httpOnly: true,
    sameSite: 'lax' as const,
    path: '/',
    ...(rememberMe ? { maxAge: SESSION_MAX_AGE_SECONDS } : {}),
    secure: process.env.NODE_ENV === 'production',
  };
}

export async function verifyStoreAdminRequest(request: Request): Promise<StoreAdminVerifyResult> {
  const cookieHeader = request.headers.get('cookie');
  const rawToken = extractCookieValueFromHeader(cookieHeader, STORE_ADMIN_SESSION_COOKIE);
  const tokenPayload = verifyStoreAdminSessionToken(rawToken);
  if (tokenPayload) {
    return {
      authenticated: true,
      authMethod: tokenPayload.authMethod,
      email: tokenPayload.email || '',
      storeKey: tokenPayload.storeKey || '',
      shouldSetCookie: false,
    };
  }

  // 플랫폼 본진(Hub)에서 Tier 2 사용자 계정이 이미 Supabase 로그인된 경우 무마찰 SSO 연동
  // (단, 사용자가 명시적으로 관리자 잠금/로그아웃을 눌렀으면 자동 재입장 생략)
  const explicitlyLocked =
    extractCookieValueFromHeader(cookieHeader, STORE_ADMIN_LOCKED_COOKIE) === '1';
  try {
    const parsedUrl = new URL(request.url);
    if (
      !explicitlyLocked &&
      isHubWorkspace() &&
      !parsedUrl.pathname.startsWith('/api/auth/session') &&
      cookieHeader?.includes('sb-')
    ) {
      const sessionRes = await fetch(`${parsedUrl.origin}/api/auth/session`, {
        headers: { cookie: cookieHeader },
        cache: 'no-store',
        signal: AbortSignal.timeout(2500),
      });
      if (sessionRes.ok) {
        const sessionData = (await sessionRes.json().catch(() => null)) as {
          authenticated?: boolean;
          user?: { email?: string } | null;
          store?: { store_key?: string } | null;
        } | null;

        if (sessionData?.authenticated && sessionData?.user) {
          const email = String(sessionData.user.email || '');
          const storeKey = String(sessionData.store?.store_key || '');
          const freshToken = createStoreAdminSessionToken({
            authMethod: 'platform-sso',
            email,
            storeKey,
          });
          return {
            authenticated: true,
            authMethod: 'platform-sso',
            email,
            storeKey,
            shouldSetCookie: true,
            freshToken,
          };
        }
      }
    }
  } catch {
    // ignore SSO fallback lookup errors
  }

  return {
    authenticated: true,
    authMethod: 'open-access',
    email: '',
    storeKey: getConfiguredGdrStoreKey(),
    shouldSetCookie: false,
  };
}

export async function requireStoreAdminResponse(
  request: Request
): Promise<
  { ok: true; session: StoreAdminVerifyResult } | { ok: false; response: NextResponse }
> {
  const session = await verifyStoreAdminRequest(request);
  if (!session.authenticated) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: '스토어 관리자(사용자) 인증이 필요합니다. /admin01 에서 로그인해 주세요.' },
        { status: 401 }
      ),
    };
  }
  return { ok: true, session };
}

export async function authenticateStoreAdmin(input: {
  mode: 'password' | 'email';
  password: string;
  email?: string;
  ip: string;
}): Promise<
  | {
      ok: true;
      token: string;
      authMethod: StoreAdminAuthMethod;
      email?: string;
      storeKey?: string;
    }
  | { ok: false; status: number; error: string }
> {
  const lockout = getAdminLockoutMessage(input.ip);
  if (lockout) {
    return { ok: false, status: 429, error: lockout };
  }

  const pwd = (input.password || '').trim();
  if (!pwd) {
    return { ok: false, status: 400, error: '비밀번호를 입력해 주세요.' };
  }

  if (input.mode === 'password') {
    const configuredPw = getConfiguredStoreAdminPassword();
    if (configuredPw) {
      if (verifyStoreAdminPasswordValue(pwd, configuredPw)) {
        clearAdminFailedAttempt(input.ip);
        const token = createStoreAdminSessionToken({
          authMethod: 'password',
          stampBasis: configuredPw,
        });
        return { ok: true, token, authMethod: 'password' };
      }
      const lockMsg = recordAdminFailedAttempt(input.ip);
      return {
        ok: false,
        status: lockMsg ? 429 : 401,
        error: lockMsg || '스토어 관리자 비밀번호가 올바르지 않습니다.',
      };
    }

    // 배포된 독립 스토어에서 STORE_ADMIN_PASSWORD 미설정 시 GDR_STORE_KEY 비상 복구 인증
    const fallbackStoreKey = getConfiguredGdrStoreKey();
    if (fallbackStoreKey.length >= 12) {
      try {
        const a = Buffer.from(pwd, 'utf-8');
        const b = Buffer.from(fallbackStoreKey, 'utf-8');
        if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
          clearAdminFailedAttempt(input.ip);
          const token = createStoreAdminSessionToken({
            authMethod: 'store-key',
            storeKey: fallbackStoreKey,
            stampBasis: fallbackStoreKey,
          });
          return {
            ok: true,
            token,
            authMethod: 'store-key',
            storeKey: fallbackStoreKey,
          };
        }
      } catch {}
    }

    const lockMsg = recordAdminFailedAttempt(input.ip);
    return {
      ok: false,
      status: lockMsg ? 429 : 401,
      error:
        lockMsg ||
        '스토어 관리자 비밀번호가 올바르지 않거나 초기 비밀번호 설정이 필요합니다.',
    };
  }

  // mode === 'email' (Tier 2 사용자 계정 또는 독립 스토어 Supabase owner 계정)
  const cleanEmail = (input.email || '').trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, status: 400, error: '올바른 운영자 이메일 주소를 입력해 주세요.' };
  }

  const keys = getEffectiveEnvKeys();
  const sbUrl = keys.NEXT_PUBLIC_SUPABASE_URL.trim();
  const sbAnon = keys.NEXT_PUBLIC_SUPABASE_ANON_KEY.trim();
  const sbService = keys.SUPABASE_SERVICE_ROLE_KEY.trim();

  if (!sbUrl.startsWith('http') || !sbAnon) {
    return {
      ok: false,
      status: 400,
      error:
        '아직 Supabase 운영자 계정이 연결되지 않았습니다. [관리자 비밀번호] 탭으로 로그인해 주세요.',
    };
  }

  const anonClient = createClient(sbUrl, sbAnon, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: signInData, error: signInErr } = await anonClient.auth.signInWithPassword({
    email: cleanEmail,
    password: pwd,
  });

  if (signInErr || !signInData?.user) {
    const lockMsg = recordAdminFailedAttempt(input.ip);
    return {
      ok: false,
      status: lockMsg ? 429 : 401,
      error: lockMsg || '운영자 이메일 또는 비밀번호가 올바르지 않습니다.',
    };
  }

  const user = signInData.user;
  const meta = (user.user_metadata || {}) as Record<string, unknown>;

  // 3계층(최종 소비자) 계정의 2계층(스토어 관리자) 침범 엄격 차단
  if (meta.account_type === 'customer' || meta.role === 'customer') {
    recordAdminFailedAttempt(input.ip);
    return {
      ok: false,
      status: 403,
      error: '쇼핑몰 일반 소비자(단골) 계정으로는 스토어 관리자실에 접속할 수 없습니다.',
    };
  }

  const hubMode = isHubWorkspace();
  let resolvedStoreKey = '';

  if (hubMode) {
    if (sbService) {
      try {
        const adminSb = createClient(sbUrl, sbService, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const { data: storeRow } = await adminSb
          .from('gdr_stores')
          .select('store_key')
          .eq('user_id', user.id)
          .maybeSingle();
        if (storeRow?.store_key) {
          resolvedStoreKey = String(storeRow.store_key).trim();
        }
      } catch {}
    }
    clearAdminFailedAttempt(input.ip);
    const token = createStoreAdminSessionToken({
      authMethod: 'supabase-owner',
      email: user.email || cleanEmail,
      storeKey: resolvedStoreKey,
    });
    return {
      ok: true,
      token,
      authMethod: 'supabase-owner',
      email: user.email || cleanEmail,
      storeKey: resolvedStoreKey,
    };
  }

  // 독립 분양 스토어 Supabase: owner 메타데이터 또는 public.profiles role='owner' 검증 필수
  let isOwner = meta.account_type === 'owner' || meta.role === 'owner';
  if (!isOwner && sbService) {
    try {
      const adminSb = createClient(sbUrl, sbService, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: prof } = await adminSb
        .from('profiles')
        .select('role')
        .eq('user_id', user.id)
        .maybeSingle();
      if (prof?.role === 'owner') {
        isOwner = true;
      }
    } catch {}
  }

  if (!isOwner) {
    recordAdminFailedAttempt(input.ip);
    return {
      ok: false,
      status: 403,
      error: '스토어 운영자(owner) 권한이 확인된 계정만 관리자실에 로그인할 수 있습니다.',
    };
  }

  clearAdminFailedAttempt(input.ip);
  const token = createStoreAdminSessionToken({
    authMethod: 'supabase-owner',
    email: user.email || cleanEmail,
    storeKey: getConfiguredGdrStoreKey(),
  });
  return {
    ok: true,
    token,
    authMethod: 'supabase-owner',
    email: user.email || cleanEmail,
    storeKey: getConfiguredGdrStoreKey(),
  };
}

export async function verifyCrmPackServerAccess(
  request: Request,
  sessionStoreKey?: string,
  options?: { requireV2?: boolean }
): Promise<{ ok: true } | { ok: false; response: NextResponse }> {
  // 독립 CRM 연구실(My-Gadoory-CRM-Pack)에서 GDR 키 없이 로컬 개발 중일 때는 연구 테스트 허용
  if (isStandaloneCrmPackLab() && !getConfiguredGdrStoreKey() && !sessionStoreKey) {
    return { ok: true };
  }

  const origin = new URL(request.url).origin;
  const wallet = await getGdrWalletSummary(origin, sessionStoreKey || undefined);

  if (!wallet.isUnlocked) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          ok: false,
          error:
            '현재 가두리 CRM 팩 이용 권한이 잠금(미연결·기간 만료·일시정지) 상태입니다. 수퍼관리자 승인 상태를 확인해 주세요.',
        },
        { status: 403 }
      ),
    };
  }

  if (options?.requireV2 && resolveCrmPackTierLocal(wallet.store?.cohort) === 'v1') {
    return {
      ok: false,
      response: NextResponse.json(
        {
          ok: false,
          error:
            '해당 기능은 CRM Pack v2.0 Pro 전용 기능입니다. 수퍼관리자에게 버전 업그레이드를 문의해 주세요.',
        },
        { status: 403 }
      ),
    };
  }

  return { ok: true };
}

export function validateNewStoreAdminPassword(newPassword: string): string | null {
  if (!validatePassword(newPassword)) {
    return '비밀번호는 영문, 숫자, 특수문자를 포함하여 8자 이상이어야 합니다.';
  }
  return null;
}

export function isSupabaseConnectedForStoreAdmin(): boolean {
  return getEnvStatusSummary().supabaseConnected;
}

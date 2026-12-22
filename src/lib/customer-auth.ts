import crypto, { randomInt } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { CustomerProfile } from '@/types/store';
import { getEffectiveEnvKeys, getEnvStatusSummary } from '@/lib/env-status';
import { validatePassword } from '@/lib/password-policy';
import {
  findRawCustomerByIdentifier,
  getRawCustomerById,
  getSupabaseAdmin,
  registerCustomerOrUpsert,
  stripSensitiveCustomerFields,
  updateCustomerProfile,
} from '@/lib/data-engine';

export const CUSTOMER_SESSION_COOKIE = 'gdr_customer_session';
const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;
const RECOVERY_TOKEN_TTL_MS = 60 * 60 * 1000;

export interface CustomerSessionPayload {
  customerId: string;
  userId?: string | null;
  phone: string;
  email?: string;
  exp: number;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isUuid(val?: string | null): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    String(val || '').trim()
  );
}

function formatKoreanPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 11);
  if (digits.length < 4) return digits;
  if (digits.length < 8) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  if (digits.length <= 10) return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
}

function getCustomerAuthSecret(): string {
  const keys = getEffectiveEnvKeys();
  const base =
    keys.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.GDR_STORE_KEY ||
    process.env.GDR_SUPER_ADMIN_PASSWORD ||
    'gadoory-customer-auth-default-secret-v1';
  return crypto.createHash('sha256').update(`gdr-cust:${base}`).digest('hex');
}

function signHmacPayload(encoded: string): string {
  return crypto
    .createHmac('sha256', getCustomerAuthSecret())
    .update(encoded)
    .digest('base64url');
}

/**
 * 단골 고객용 임시 비밀번호 생성 (영문·숫자·특수문자 포함 8자 이상 항상 충족)
 */
export function generateCustomerTempPassword(): string {
  const digits = randomInt(1000, 10000);
  return `Store${digits}!`;
}

export function hashCustomerPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyCustomerPassword(plain: string, stored?: string | null): boolean {
  if (!stored || !plain) return false;
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(plain, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function createCustomerSessionToken(params: {
  customerId: string;
  userId?: string | null;
  phone: string;
  email?: string;
}): string {
  const payload: CustomerSessionPayload = {
    customerId: params.customerId,
    userId: params.userId || null,
    phone: params.phone,
    email: params.email || '',
    exp: Date.now() + SESSION_MAX_AGE_SECONDS * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = signHmacPayload(encoded);
  return `${encoded}.${sig}`;
}

export function verifyCustomerSessionToken(token?: string | null): CustomerSessionPayload | null {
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
    ) as CustomerSessionPayload;
    if (!parsed?.customerId || !parsed?.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function extractCookieValue(cookieHeader: string | null, name: string): string | null {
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

export function readCustomerSessionFromRequest(request: Request): CustomerSessionPayload | null {
  const cookieHeader = request.headers.get('cookie');
  const rawToken = extractCookieValue(cookieHeader, CUSTOMER_SESSION_COOKIE);
  return verifyCustomerSessionToken(rawToken);
}

export function getCustomerSessionCookieOptions(rememberMe = true) {
  return {
    name: CUSTOMER_SESSION_COOKIE,
    httpOnly: true,
    sameSite: 'lax' as const,
    path: '/',
    ...(rememberMe ? { maxAge: SESSION_MAX_AGE_SECONDS } : {}),
    secure: process.env.NODE_ENV === 'production',
  };
}

function createPreviewRecoveryToken(params: {
  customerId: string;
  email: string;
  pwdStamp: string;
}): string {
  const payload = {
    customerId: params.customerId,
    email: params.email.trim().toLowerCase(),
    pwdStamp: params.pwdStamp,
    exp: Date.now() + RECOVERY_TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = signHmacPayload(`rst:${encoded}`);
  return `pvw_${encoded}.${sig}`;
}

function verifyPreviewRecoveryToken(
  token: string
): { customerId: string; email: string; pwdStamp: string } | null {
  if (!token.startsWith('pvw_')) return null;
  const body = token.slice(4);
  const dotIdx = body.indexOf('.');
  if (dotIdx <= 0) return null;
  const encoded = body.slice(0, dotIdx);
  const sig = body.slice(dotIdx + 1);
  const expectedSig = signHmacPayload(`rst:${encoded}`);
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf-8')
    ) as { customerId: string; email: string; pwdStamp: string; exp: number };
    if (!parsed?.customerId || !parsed?.exp || Date.now() > parsed.exp) return null;
    return {
      customerId: parsed.customerId,
      email: parsed.email || '',
      pwdStamp: parsed.pwdStamp || '',
    };
  } catch {
    return null;
  }
}

function passwordFingerprint(customer: CustomerProfile): string {
  const basis = `${customer.password_hash || 'none'}:${customer.user_id || ''}`;
  return crypto.createHash('sha256').update(basis).digest('hex').slice(0, 12);
}

/**
 * 자체 도메인, Vercel 프리뷰/운영 도메인, localhost를 안전하게 판별하여 Origin 반환
 */
export function resolveStoreOrigin(headersList: Headers): string {
  const rawOrigin = (headersList.get('origin') || '').trim();
  const host = (headersList.get('x-forwarded-host') || headersList.get('host') || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const proto = (headersList.get('x-forwarded-proto') || '').split(',')[0].trim().toLowerCase();
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || '').trim().replace(/\/$/, '');

  const isValidHostFormat = /^[a-z0-9.-]+(?::\d+)?$/i.test(host);

  if (rawOrigin.startsWith('http://localhost:') || rawOrigin.startsWith('http://127.0.0.1:')) {
    return rawOrigin.replace(/\/$/, '');
  }

  if (rawOrigin.startsWith('https://')) {
    try {
      const u = new URL(rawOrigin);
      if (
        u.hostname.endsWith('.vercel.app') ||
        (siteUrl && rawOrigin.replace(/\/$/, '') === siteUrl) ||
        (isValidHostFormat && u.host.toLowerCase() === host)
      ) {
        return rawOrigin.replace(/\/$/, '');
      }
    } catch {}
  }

  if (isValidHostFormat) {
    if (host.startsWith('localhost:') || host.startsWith('127.0.0.1:')) {
      return `http://${host}`;
    }
    const scheme = proto === 'http' ? 'http' : 'https';
    return `${scheme}://${host}`;
  }

  if (siteUrl) return siteUrl;
  return process.env.VERCEL ? 'https://my-gadoory.vercel.app' : 'http://localhost:3005';
}

function getTenantSupabaseClients() {
  const status = getEnvStatusSummary();
  if (!status.supabaseConnected) return null;
  const keys = getEffectiveEnvKeys();
  const url = keys.NEXT_PUBLIC_SUPABASE_URL.trim();
  const anonKey = keys.NEXT_PUBLIC_SUPABASE_ANON_KEY.trim();
  const serviceKey = keys.SUPABASE_SERVICE_ROLE_KEY.trim();
  if (!url.startsWith('http') || !anonKey || !serviceKey) return null;

  return {
    admin: createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    }),
    anon: createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false, flowType: 'implicit' },
    }),
  };
}

function buildCustomerResetEmailHtml(params: {
  customerName?: string | null;
  brandName: string;
  resetUrl: string;
}): string {
  const safeName = escapeHtml((params.customerName || '단골 고객').trim() || '단골 고객');
  const safeBrand = escapeHtml((params.brandName || '우리 매장').trim() || '우리 매장');
  const safeUrl = escapeHtml(params.resetUrl);

  return `
  <div style="font-family:'Pretendard',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
    <div style="background:linear-gradient(135deg,#0f172a 0%,#334155 100%);padding:28px 24px;color:#ffffff;text-align:center;">
      <p style="margin:0 0 8px;font-size:12px;font-weight:700;letter-spacing:0.08em;opacity:0.85;">${safeBrand}</p>
      <h1 style="margin:0;font-size:22px;font-weight:800;">비밀번호 재설정 안내</h1>
    </div>
    <div style="padding:32px 24px;color:#1e293b;line-height:1.65;">
      <p style="margin:0 0 16px;font-size:15px;">안녕하세요, <strong>${safeName}</strong>님.</p>
      <p style="margin:0 0 24px;font-size:14px;color:#475569;">
        ${safeBrand} 단골 계정 비밀번호 재설정 요청이 접수되었습니다.<br />
        아래 버튼을 클릭하시면 사용 중인 브라우저나 모바일 기기와 관계없이 바로 새 비밀번호를 설정하실 수 있습니다.
      </p>
      <div style="text-align:center;margin:28px 0;">
        <a href="${safeUrl}" style="display:inline-block;background:#0f172a;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:14px 28px;border-radius:10px;">
          새 비밀번호 설정하기
        </a>
      </div>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px 16px;margin-top:20px;">
        <p style="margin:0 0 6px;font-size:12px;font-weight:700;color:#64748b;">버튼이 열리지 않을 경우 아래 주소를 복사해 브라우저에 붙여넣어 주세요:</p>
        <p style="margin:0;font-size:12px;color:#2563eb;word-break:break-all;">${safeUrl}</p>
      </div>
      <p style="margin:20px 0 0;font-size:12px;color:#94a3b8;">
        본인이 요청하지 않으셨다면 이 메일을 무시하셔도 됩니다. 기존 비밀번호는 변경되지 않습니다.
      </p>
    </div>
    <div style="background:#f8fafc;padding:16px 24px;border-top:1px solid #e2e8f0;text-align:center;font-size:12px;color:#94a3b8;">
      &copy; ${new Date().getFullYear()} ${safeBrand}. All rights reserved.
    </div>
  </div>`;
}

export async function sendCustomerPasswordResetEmail(params: {
  toEmail: string;
  customerName?: string | null;
  brandName: string;
  resetUrl: string;
}): Promise<{ ok: boolean; error?: string }> {
  const effectiveEnv = getEffectiveEnvKeys();
  const resendApiKey = (
    effectiveEnv.RESEND_API_KEY ||
    process.env.RESEND_API_KEY ||
    ''
  ).trim();
  if (!resendApiKey) {
    return { ok: false, error: 'RESEND_API_KEY 미설정' };
  }

  const toEmail = params.toEmail.trim();
  const brand = (params.brandName || 'My Store').trim() || 'My Store';
  const fromEmail = (
    effectiveEnv.RESEND_FROM_EMAIL ||
    process.env.RESEND_FROM_EMAIL ||
    'onboarding@resend.dev'
  ).trim();
  const subject = `[${brand}] 비밀번호 재설정 안내`;
  const html = buildCustomerResetEmailHtml({
    customerName: params.customerName,
    brandName: brand,
    resetUrl: params.resetUrl,
  });

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: `${brand} <${fromEmail}>`,
        to: [toEmail],
        subject,
        html,
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return { ok: false, error: errText || `Resend HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Resend request error',
    };
  }
}

function buildFallbackCustomerEmail(phoneDigits: string): string {
  return `${phoneDigits}@customer.gadoory.local`;
}

function isPureOwnerAuthUser(
  user?: { user_metadata?: Record<string, unknown> | null } | null
): boolean {
  const meta = (user?.user_metadata || {}) as Record<string, unknown>;
  return (meta.account_type === 'owner' || meta.role === 'owner') && meta.account_type !== 'customer';
}

/**
 * 1) 최종소비자 정식 비밀번호 회원가입 (사용자 자체 Supabase Auth 또는 로컬 체험 DB 자동 연동)
 */
export async function registerStoreCustomerWithPassword(input: {
  name: string;
  phone: string;
  email: string;
  password: string;
  gender?: 'male' | 'female' | '' | null;
  birth_date?: string | null;
  marketing_consent: boolean;
}): Promise<
  | { ok: true; customer: CustomerProfile; token: string; mode: 'live' | 'preview'; message: string }
  | { ok: false; error: string; status: number }
> {
  const safeName = input.name.trim();
  const cleanDigits = input.phone.replace(/\D/g, '');
  const formattedPhone = formatKoreanPhone(input.phone);
  const cleanEmail = input.email.trim().toLowerCase();
  const password = input.password;

  if (!safeName || cleanDigits.length < 10) {
    return { ok: false, error: '성함과 올바른 휴대폰 번호(10~11자리)를 입력해 주세요.', status: 400 };
  }
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, error: '비밀번호 찾기에 사용할 올바른 이메일 주소를 입력해 주세요.', status: 400 };
  }
  if (!validatePassword(password)) {
    return {
      ok: false,
      error: '비밀번호는 영문, 숫자, 특수문자를 포함하여 8자 이상이어야 합니다.',
      status: 400,
    };
  }

  const clients = getTenantSupabaseClients();
  if (clients) {
    const supabase = getSupabaseAdmin();
    // 기존 가입 여부 확인 (전화번호 및 이메일)
    const [phoneMatch, emailMatch] = await Promise.all([
      findRawCustomerByIdentifier(cleanDigits),
      findRawCustomerByIdentifier(cleanEmail),
    ]);

    if (
      (phoneMatch?.source === 'live' && phoneMatch.customer.user_id) ||
      (emailMatch?.source === 'live' && emailMatch.customer.user_id)
    ) {
      return {
        ok: false,
        error: '이미 정식 가입된 휴대폰 번호 또는 이메일입니다. [단골 로그인] 또는 [비밀번호 찾기]를 이용해 주세요.',
        status: 409,
      };
    }

    let hadExistingStoreForEmail = false;
    try {
      const { data: gdrCheck } = await clients.admin
        .from('gdr_stores')
        .select('id')
        .ilike('owner_email', cleanEmail)
        .limit(1);
      hadExistingStoreForEmail = Array.isArray(gdrCheck) && gdrCheck.length > 0;
    } catch {
      // gdr_stores 테이블이 없는 순수 스토어 DB일 수 있음
    }

    const { data: createdAuth, error: createErr } = await clients.admin.auth.admin.createUser({
      email: cleanEmail,
      password,
      email_confirm: true,
      user_metadata: {
        role: 'customer',
        account_type: 'customer',
        name: safeName,
        phone_number: formattedPhone,
        gender: input.gender || '',
        birth_date: input.birth_date || '',
        marketing_consent: input.marketing_consent,
      },
    });

    if (createErr || !createdAuth?.user) {
      const msg = createErr?.message?.toLowerCase() || '';
      if (msg.includes('already') || msg.includes('registered') || msg.includes('exists')) {
        return {
          ok: false,
          error: '이미 등록된 이메일입니다. [단골 로그인] 또는 [비밀번호 찾기]를 이용해 주세요.',
          status: 409,
        };
      }
      return {
        ok: false,
        error: createErr?.message || '회원가입 처리 중 오류가 발생했습니다.',
        status: 400,
      };
    }

    const authUserId = createdAuth.user.id;

    // 구버전 DB 트리거 방어: 최종소비자 가입으로 gdr_stores가 잘못 추가됐다면 즉시 정리
    if (!hadExistingStoreForEmail) {
      try {
        await clients.admin.from('gdr_stores').delete().eq('user_id', authUserId);
      } catch {}
    }

    // public.profiles 연결 및 웰컴 혜택 보장
    let finalCustomer: CustomerProfile | null = null;
    if (supabase) {
      const { data: byPhone } = await supabase
        .from('profiles')
        .select('*')
        .eq('phone', formattedPhone)
        .maybeSingle();
      const { data: byUser } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', authUserId)
        .maybeSingle();

      if (byPhone && byUser && byPhone.id !== byUser.id) {
        try {
          await supabase.from('profiles').delete().eq('id', byUser.id);
        } catch {}
      }

      const targetRow = byPhone || byUser;
      if (targetRow) {
        const currentPoints = Number(targetRow.points || 0);
        const currentStamps = Number(targetRow.stamps || 0);
        const currentCoupons = Array.isArray(targetRow.coupons) ? targetRow.coupons : [];
        const hasAnyReward = currentPoints > 0 || currentStamps > 0 || currentCoupons.length > 0;

        const updateFields: Record<string, unknown> = {
          user_id: authUserId,
          role: 'customer',
          store_id: targetRow.store_id || 'default',
          name: safeName,
          phone: formattedPhone,
          email: cleanEmail,
          marketing_consent: input.marketing_consent,
          ...(input.gender !== undefined ? { gender: input.gender || '' } : {}),
          ...(input.birth_date !== undefined ? { birth_date: input.birth_date || null } : {}),
          ...(!hasAnyReward
            ? {
                points: 1000,
                stamps: 1,
                coupons: ['WELCOME3000'],
                tags: ['#신규회원', '#웰컴타깃'],
              }
            : {}),
        };
        const { data: updated } = await supabase
          .from('profiles')
          .update(updateFields)
          .eq('id', targetRow.id)
          .select('*')
          .single();
        if (updated) {
          finalCustomer = stripSensitiveCustomerFields(updated as CustomerProfile);
        }
      }
    }

    if (!finalCustomer) {
      const res = await registerCustomerOrUpsert({
        name: safeName,
        phone: formattedPhone,
        email: cleanEmail,
        gender: input.gender || '',
        birth_date: input.birth_date || null,
        marketing_consent: input.marketing_consent,
        memo: '자사몰 정식 회원가입 단골',
        grantWelcomeBenefit: true,
        user_id: authUserId,
      });
      finalCustomer = res.customer;
    }

    const token = createCustomerSessionToken({
      customerId: finalCustomer.id,
      userId: authUserId,
      phone: finalCustomer.phone,
      email: finalCustomer.email || cleanEmail,
    });

    return {
      ok: true,
      customer: finalCustomer,
      token,
      mode: 'live',
      message: `${finalCustomer.name}님 환영합니다! 가입과 함께 웰컴 3종 혜택이 지급되었습니다.`,
    };
  }

  // 프리뷰 / 로컬 체험 DB 모드
  const [phoneMatch, emailMatch] = await Promise.all([
    findRawCustomerByIdentifier(cleanDigits),
    findRawCustomerByIdentifier(cleanEmail),
  ]);
  if (phoneMatch?.customer.password_hash || emailMatch?.customer.password_hash) {
    return {
      ok: false,
      error: '이미 가입된 휴대폰 번호 또는 이메일입니다. [단골 로그인] 또는 [비밀번호 찾기]를 이용해 주세요.',
      status: 409,
    };
  }

  const passwordHash = hashCustomerPassword(password);
  const res = await registerCustomerOrUpsert({
    name: safeName,
    phone: formattedPhone,
    email: cleanEmail,
    gender: input.gender || '',
    birth_date: input.birth_date || null,
    marketing_consent: input.marketing_consent,
    memo: '자사몰 정식 회원가입 단골',
    grantWelcomeBenefit: true,
    password_hash: passwordHash,
  });

  const token = createCustomerSessionToken({
    customerId: res.customer.id,
    userId: null,
    phone: res.customer.phone,
    email: res.customer.email || cleanEmail,
  });

  return {
    ok: true,
    customer: res.customer,
    token,
    mode: 'preview',
    message: `${res.customer.name}님 환영합니다! 가입과 함께 웰컴 3종 혜택이 지급되었습니다.`,
  };
}

/**
 * 2) 최종소비자 로그인 (휴대폰 번호 또는 이메일 + 정식 비밀번호)
 */
export async function loginStoreCustomer(input: {
  identifier: string;
  password: string;
}): Promise<
  | { ok: true; customer: CustomerProfile; token: string }
  | { ok: false; error: string; status: number }
> {
  const identifier = input.identifier.trim();
  const password = input.password;

  if (!identifier || !password) {
    return { ok: false, error: '휴대폰 번호(또는 이메일)와 비밀번호를 모두 입력해 주세요.', status: 400 };
  }

  const found = await findRawCustomerByIdentifier(identifier);
  const clients = getTenantSupabaseClients();

  if (!found) {
    // Live Supabase Auth에만 존재하고 profiles 동기화가 필요한 이메일 로그인 Fallback
    if (clients && identifier.includes('@')) {
      const lowerEmail = identifier.toLowerCase();
      const { data: signInData, error: signInErr } = await clients.anon.auth.signInWithPassword({
        email: lowerEmail,
        password,
      });
      if (!signInErr && signInData?.user) {
        if (isPureOwnerAuthUser(signInData.user)) {
          return {
            ok: false,
            error:
              '스토어 운영자(사용자) 계정입니다. 스토어 관리자실(/admin01)에서 로그인해 주세요.',
            status: 403,
          };
        }
        const meta = (signInData.user.user_metadata || {}) as Record<string, unknown>;
        const metaRole = String(meta.account_type || meta.role || '');
        if (metaRole !== 'owner') {
          const fallbackName = String(meta.name || '단골고객');
          const fallbackPhone = String(meta.phone_number || `010-0000-${signInData.user.id.slice(0, 4)}`);
          const upserted = await registerCustomerOrUpsert({
            name: fallbackName,
            phone: fallbackPhone,
            email: lowerEmail,
            marketing_consent: meta.marketing_consent !== false,
            user_id: signInData.user.id,
            grantWelcomeBenefit: true,
          });
          const token = createCustomerSessionToken({
            customerId: upserted.customer.id,
            userId: signInData.user.id,
            phone: upserted.customer.phone,
            email: upserted.customer.email,
          });
          return { ok: true, customer: upserted.customer, token };
        }
      }
    }
    return {
      ok: false,
      error: '가입 내역을 찾을 수 없습니다. 번호·이메일을 확인하시거나 [단골 회원가입]을 진행해 주세요.',
      status: 401,
    };
  }

  const { customer, source } = found;

  if (source === 'live' && customer.user_id && clients) {
    let authEmail = (customer.email || '').trim().toLowerCase();
    try {
      const { data: uData } = await clients.admin.auth.admin.getUserById(customer.user_id);
      if (uData?.user?.email) {
        authEmail = uData.user.email.toLowerCase();
      }
    } catch {}

    if (!authEmail) {
      authEmail = buildFallbackCustomerEmail(customer.phone.replace(/\D/g, ''));
    }

    const { data: liveSignData, error: authErr } = await clients.anon.auth.signInWithPassword({
      email: authEmail,
      password,
    });
    if (authErr) {
      return {
        ok: false,
        error: '비밀번호가 올바르지 않습니다. 잊으셨다면 [비밀번호 찾기]를 이용해 주세요.',
        status: 401,
      };
    }
    const profileRole = (customer as CustomerProfile & { role?: string }).role;
    if (isPureOwnerAuthUser(liveSignData?.user) && profileRole === 'owner') {
      return {
        ok: false,
        error: '스토어 운영자(사용자) 계정입니다. 스토어 관리자실(/admin01)에서 로그인해 주세요.',
        status: 403,
      };
    }

    const cleanCustomer = stripSensitiveCustomerFields(customer);
    const token = createCustomerSessionToken({
      customerId: cleanCustomer.id,
      userId: customer.user_id,
      phone: cleanCustomer.phone,
      email: cleanCustomer.email,
    });
    return { ok: true, customer: cleanCustomer, token };
  }

  // password_hash 기반 검증 (프리뷰 모드 또는 Live 테이블 해시 폴백)
  if (!customer.password_hash) {
    return {
      ok: false,
      error:
        '아직 비밀번호가 설정되지 않은 기존 간편단골 계정입니다. [비밀번호 찾기]로 메일 재설정하시거나 매장에 임시비밀번호 발급을 요청해 주세요.',
      status: 401,
    };
  }

  if (!verifyCustomerPassword(password, customer.password_hash)) {
    return {
      ok: false,
      error: '비밀번호가 올바르지 않습니다. 잊으셨다면 [비밀번호 찾기]를 이용해 주세요.',
      status: 401,
    };
  }

  const cleanCustomer = stripSensitiveCustomerFields(customer);
  const token = createCustomerSessionToken({
    customerId: cleanCustomer.id,
    userId: customer.user_id || null,
    phone: cleanCustomer.phone,
    email: cleanCustomer.email,
  });
  return { ok: true, customer: cleanCustomer, token };
}

/**
 * 3) 로그인 상태 단골 본인의 비밀번호 즉시 변경
 */
export async function changeStoreCustomerPassword(input: {
  session: CustomerSessionPayload;
  newPassword: string;
}): Promise<{ ok: true; message: string } | { ok: false; error: string; status: number }> {
  if (!validatePassword(input.newPassword)) {
    return {
      ok: false,
      error: '비밀번호는 영문, 숫자, 특수문자를 포함하여 8자 이상이어야 합니다.',
      status: 400,
    };
  }

  const found = await getRawCustomerById(input.session.customerId);
  if (!found) {
    return { ok: false, error: '회원 정보를 찾을 수 없습니다.', status: 404 };
  }

  const { customer, source } = found;
  const clients = getTenantSupabaseClients();

  if (source === 'live' && customer.user_id && clients) {
    const { error } = await clients.admin.auth.admin.updateUserById(customer.user_id, {
      password: input.newPassword,
      email_confirm: true,
    });
    if (error) {
      return { ok: false, error: error.message || '비밀번호 변경에 실패했습니다.', status: 500 };
    }
    return { ok: true, message: '비밀번호가 안전하게 변경되었습니다.' };
  }

  const passwordHash = hashCustomerPassword(input.newPassword);
  await updateCustomerProfile(customer.id, { password_hash: passwordHash });
  return { ok: true, message: '비밀번호가 안전하게 변경되었습니다.' };
}

/**
 * 4) 최종소비자 본인 비밀번호 찾기 메일 요청
 */
export async function requestStoreCustomerPasswordReset(input: {
  email: string;
  origin: string;
  brandName: string;
}): Promise<{
  ok: boolean;
  emailSent?: boolean;
  previewResetUrl?: string;
  message: string;
  error?: string;
}> {
  const cleanEmail = input.email.trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return {
      ok: false,
      message: '올바른 이메일 주소를 입력해 주세요.',
      error: '올바른 이메일 주소를 입력해 주세요.',
    };
  }

  const found = await findRawCustomerByIdentifier(cleanEmail);
  const clients = getTenantSupabaseClients();
  const effectiveEnv = getEffectiveEnvKeys();
  const hasResend = Boolean((effectiveEnv.RESEND_API_KEY || process.env.RESEND_API_KEY || '').trim());

  if (found && found.source === 'live' && clients) {
    if (hasResend) {
      if (!found.customer.user_id) {
        const tempPwd = generateCustomerTempPassword();
        const { data: created } = await clients.admin.auth.admin.createUser({
          email: cleanEmail,
          password: tempPwd,
          email_confirm: true,
          user_metadata: {
            role: 'customer',
            account_type: 'customer',
            name: found.customer.name,
            phone_number: found.customer.phone,
          },
        });
        if (created?.user?.id) {
          await updateCustomerProfile(found.customer.id, { user_id: created.user.id });
        }
      }

      const { data: linkData } = await clients.admin.auth.admin.generateLink({
        type: 'recovery',
        email: cleanEmail,
        options: {
          redirectTo: `${input.origin}/customer-reset-password`,
        },
      });
      const hashedToken = linkData?.properties?.hashed_token;
      if (hashedToken) {
        const resetUrl = `${input.origin}/customer-reset-password?token_hash=${encodeURIComponent(
          hashedToken
        )}&type=recovery`;
        const mailRes = await sendCustomerPasswordResetEmail({
          toEmail: cleanEmail,
          customerName: found.customer.name,
          brandName: input.brandName,
          resetUrl,
        });
        return {
          ok: true,
          emailSent: mailRes.ok,
          message: mailRes.ok
            ? '입력하신 이메일로 비밀번호 재설정 링크를 발송했습니다.'
            : '재설정 요청이 접수되었습니다. 메일함이 비어있다면 스팸함을 확인하거나 매장에 문의해 주세요.',
        };
      }
    }

    // Resend 미연결 시 사용자 자체 Supabase 기본 메일러(resetPasswordForEmail) 발송
    const { error: resetErr } = await clients.anon.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: `${input.origin}/customer-reset-password`,
    });
    return {
      ok: true,
      emailSent: !resetErr,
      message: !resetErr
        ? '입력하신 이메일로 비밀번호 재설정 링크를 발송했습니다.'
        : '비밀번호 재설정 안내가 접수되었습니다. 메일이 도착하지 않으면 매장에 임시비밀번호를 요청해 주세요.',
    };
  }

  // 프리뷰 모드 또는 기존 체험 단골
  if (found) {
    const token = createPreviewRecoveryToken({
      customerId: found.customer.id,
      email: cleanEmail,
      pwdStamp: passwordFingerprint(found.customer),
    });
    const resetUrl = `${input.origin}/customer-reset-password?token_hash=${encodeURIComponent(
      token
    )}&type=recovery`;

    if (hasResend) {
      const mailRes = await sendCustomerPasswordResetEmail({
        toEmail: cleanEmail,
        customerName: found.customer.name,
        brandName: input.brandName,
        resetUrl,
      });
      return {
        ok: true,
        emailSent: mailRes.ok,
        ...(mailRes.ok ? {} : { previewResetUrl: resetUrl }),
        message: mailRes.ok
          ? '입력하신 이메일로 비밀번호 재설정 링크를 발송했습니다.'
          : '이메일 발송이 제한되어 체험용 재설정 링크를 바로 열 수 있도록 준비했습니다.',
      };
    }

    return {
      ok: true,
      emailSent: false,
      previewResetUrl: resetUrl,
      message:
        '현재 체험(메일 키 연결 전) 모드입니다. 아래 [새 비밀번호 설정 링크 바로 열기] 버튼으로 재설정 화면을 테스트할 수 있습니다.',
    };
  }

  // 존재하지 않는 이메일에도 계정 유무 노출 방지
  return {
    ok: true,
    emailSent: true,
    message: '가입된 이메일이라면 몇 분 이내에 비밀번호 재설정 메일이 도착합니다.',
  };
}

/**
 * 5) 재설정 링크 토큰(`token_hash` 또는 `access_token`) 검증 후 새 비밀번호 확정
 */
export async function completeStoreCustomerPasswordReset(input: {
  tokenHash?: string;
  accessToken?: string;
  newPassword: string;
}): Promise<{ ok: true; message: string } | { ok: false; error: string; status: number }> {
  if (!validatePassword(input.newPassword)) {
    return {
      ok: false,
      error: '비밀번호는 영문, 숫자, 특수문자를 포함하여 8자 이상이어야 합니다.',
      status: 400,
    };
  }

  const tokenHash = (input.tokenHash || '').trim();
  const accessToken = (input.accessToken || '').trim();

  if (tokenHash.startsWith('pvw_')) {
    const verified = verifyPreviewRecoveryToken(tokenHash);
    if (!verified) {
      return {
        ok: false,
        error: '재설정 링크가 만료되었거나 유효하지 않습니다. 다시 요청해 주세요.',
        status: 400,
      };
    }
    const found = await getRawCustomerById(verified.customerId);
    if (!found) {
      return { ok: false, error: '해당 단골 정보를 찾을 수 없습니다.', status: 404 };
    }
    if (passwordFingerprint(found.customer) !== verified.pwdStamp) {
      return {
        ok: false,
        error: '이미 사용되었거나 만료된 재설정 링크입니다. 다시 요청해 주세요.',
        status: 400,
      };
    }
    await updateCustomerProfile(found.customer.id, {
      password_hash: hashCustomerPassword(input.newPassword),
    });
    return { ok: true, message: '새 비밀번호가 설정되었습니다. 이제 로그인하실 수 있습니다.' };
  }

  const clients = getTenantSupabaseClients();
  if (!clients) {
    return {
      ok: false,
      error: '만료되었거나 유효하지 않은 비밀번호 재설정 링크입니다.',
      status: 400,
    };
  }

  if (tokenHash) {
    const { data, error } = await clients.anon.auth.verifyOtp({
      token_hash: tokenHash,
      type: 'recovery',
    });
    if (error || !data?.user?.id) {
      return {
        ok: false,
        error: '재설정 링크가 만료되었거나 이미 사용되었습니다. 비밀번호 찾기를 다시 진행해 주세요.',
        status: 400,
      };
    }
    if (isPureOwnerAuthUser(data.user)) {
      return {
        ok: false,
        error: '스토어 운영자 계정은 관리자 비밀번호 재설정 경로를 이용해 주세요.',
        status: 403,
      };
    }
    const { error: updErr } = await clients.admin.auth.admin.updateUserById(data.user.id, {
      password: input.newPassword,
      email_confirm: true,
    });
    if (updErr) {
      return {
        ok: false,
        error: updErr.message || '비밀번호 변경 중 오류가 발생했습니다.',
        status: 500,
      };
    }
    return { ok: true, message: '새 비밀번호가 안전하게 저장되었습니다.' };
  }

  if (accessToken) {
    const { data, error } = await clients.admin.auth.getUser(accessToken);
    if (error || !data?.user?.id) {
      return {
        ok: false,
        error: '인증 토큰이 만료되었거나 유효하지 않습니다. 비밀번호 찾기를 다시 진행해 주세요.',
        status: 400,
      };
    }
    if (isPureOwnerAuthUser(data.user)) {
      return {
        ok: false,
        error: '스토어 운영자 계정은 관리자 비밀번호 재설정 경로를 이용해 주세요.',
        status: 403,
      };
    }
    const { error: updErr } = await clients.admin.auth.admin.updateUserById(data.user.id, {
      password: input.newPassword,
      email_confirm: true,
    });
    if (updErr) {
      return {
        ok: false,
        error: updErr.message || '비밀번호 변경 중 오류가 발생했습니다.',
        status: 500,
      };
    }
    return { ok: true, message: '새 비밀번호가 안전하게 저장되었습니다.' };
  }

  return {
    ok: false,
    error: '유효한 비밀번호 재설정 토큰이 확인되지 않았습니다.',
    status: 400,
  };
}

/**
 * 6) 스토어 관리자(사용자) 360° 단골 차트 — 단골 비밀번호 리셋 / 재설정 링크 생성
 */
export async function adminResetStoreCustomerPassword(input: {
  customerId: string;
  mode: 'direct' | 'email';
  newPassword?: string;
  origin: string;
  brandName: string;
}): Promise<
  | {
      ok: true;
      mode: 'direct' | 'email';
      temporaryPassword?: string;
      resetUrl?: string;
      emailSent?: boolean;
      email?: string;
      message: string;
    }
  | { ok: false; error: string; status: number }
> {
  const found = await getRawCustomerById(input.customerId);
  if (!found) {
    return { ok: false, error: '해당 단골 고객을 찾을 수 없습니다.', status: 404 };
  }

  const { customer, source } = found;
  const clients = getTenantSupabaseClients();

  if (input.mode === 'direct') {
    const passwordToSet =
      typeof input.newPassword === 'string' && input.newPassword.trim()
        ? input.newPassword.trim()
        : generateCustomerTempPassword();

    if (!validatePassword(passwordToSet)) {
      return {
        ok: false,
        error: '비밀번호는 영문, 숫자, 특수문자를 포함하여 8자 이상이어야 합니다.',
        status: 400,
      };
    }

    if (source === 'live' && isUuid(customer.id) && clients) {
      let targetUserId = customer.user_id || null;

      if (targetUserId) {
        const { error: updErr } = await clients.admin.auth.admin.updateUserById(targetUserId, {
          password: passwordToSet,
          email_confirm: true,
        });
        if (updErr) {
          return {
            ok: false,
            error: updErr.message || '수파베이스 Auth 비밀번호 변경에 실패했습니다.',
            status: 500,
          };
        }
      } else {
        const cleanDigits = (customer.phone || '').replace(/\D/g, '') || customer.id.slice(0, 8);
        const targetEmail =
          (customer.email || '').trim().toLowerCase() || buildFallbackCustomerEmail(cleanDigits);

        const { data: created, error: createErr } = await clients.admin.auth.admin.createUser({
          email: targetEmail,
          password: passwordToSet,
          email_confirm: true,
          user_metadata: {
            role: 'customer',
            account_type: 'customer',
            name: customer.name,
            phone_number: customer.phone,
          },
        });

        if (created?.user?.id) {
          targetUserId = created.user.id;
        } else if (createErr) {
          // 동일 이메일 auth 유저가 이미 있을 경우 목록 조회 후 매칭
          const { data: listRes } = await clients.admin.auth.admin.listUsers({
            page: 1,
            perPage: 200,
          });
          const matchedUser = listRes?.users?.find(
            (u) => (u.email || '').toLowerCase() === targetEmail
          );
          if (!matchedUser) {
            return {
              ok: false,
              error: createErr.message || '단골 계정 Auth 생성 중 오류가 발생했습니다.',
              status: 500,
            };
          }
          targetUserId = matchedUser.id;
          await clients.admin.auth.admin.updateUserById(targetUserId, {
            password: passwordToSet,
            email_confirm: true,
          });
        }

        if (targetUserId) {
          await updateCustomerProfile(customer.id, { user_id: targetUserId });
        }
      }

      return {
        ok: true,
        mode: 'direct',
        temporaryPassword: passwordToSet,
        email: customer.email || '',
        message: '단골 비밀번호가 즉시 변경되었습니다.',
      };
    }

    // 프리뷰/로컬 체험 DB 저장
    await updateCustomerProfile(customer.id, {
      password_hash: hashCustomerPassword(passwordToSet),
    });

    return {
      ok: true,
      mode: 'direct',
      temporaryPassword: passwordToSet,
      email: customer.email || '',
      message: '단골 비밀번호가 즉시 변경되었습니다.',
    };
  }

  // mode === 'email'
  const cleanEmail = (customer.email || '').trim().toLowerCase();
  if (!cleanEmail || cleanEmail.endsWith('@customer.gadoory.local')) {
    return {
      ok: false,
      error:
        '이메일 주소가 없는 단골입니다. [기본 정보 수정] 탭에서 이메일을 먼저 저장하거나 위 [비밀번호 즉시 변경]으로 임시비밀번호를 발급해 주세요.',
      status: 400,
    };
  }

  let resetUrl = '';
  if (source === 'live' && isUuid(customer.id) && clients) {
    if (!customer.user_id) {
      const tempPwd = generateCustomerTempPassword();
      const { data: created } = await clients.admin.auth.admin.createUser({
        email: cleanEmail,
        password: tempPwd,
        email_confirm: true,
        user_metadata: {
          role: 'customer',
          account_type: 'customer',
          name: customer.name,
          phone_number: customer.phone,
        },
      });
      if (created?.user?.id) {
        await updateCustomerProfile(customer.id, { user_id: created.user.id });
      }
    }

    const { data: linkData, error: linkErr } = await clients.admin.auth.admin.generateLink({
      type: 'recovery',
      email: cleanEmail,
      options: {
        redirectTo: `${input.origin}/customer-reset-password`,
      },
    });
    const hashedToken = linkData?.properties?.hashed_token;
    if (linkErr || !hashedToken) {
      return {
        ok: false,
        error: linkErr?.message || '비밀번호 재설정 링크 생성에 실패했습니다.',
        status: 500,
      };
    }
    resetUrl = `${input.origin}/customer-reset-password?token_hash=${encodeURIComponent(
      hashedToken
    )}&type=recovery`;
  } else {
    const token = createPreviewRecoveryToken({
      customerId: customer.id,
      email: cleanEmail,
      pwdStamp: passwordFingerprint(customer),
    });
    resetUrl = `${input.origin}/customer-reset-password?token_hash=${encodeURIComponent(
      token
    )}&type=recovery`;
  }

  const mailRes = await sendCustomerPasswordResetEmail({
    toEmail: cleanEmail,
    customerName: customer.name,
    brandName: input.brandName,
    resetUrl,
  });

  return {
    ok: true,
    mode: 'email',
    resetUrl,
    emailSent: mailRes.ok,
    email: cleanEmail,
    message: mailRes.ok
      ? `${cleanEmail} 로 재설정 이메일을 발송했습니다.`
      : '재설정 링크가 생성되었습니다. (하단 링크를 복사해 카톡·문자로 전달해 주세요)',
  };
}

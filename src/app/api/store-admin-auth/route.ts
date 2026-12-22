import { NextResponse } from 'next/server';
import {
  authenticateStoreAdmin,
  getClientIpFromRequest,
  getConfiguredGdrStoreKey,
  getConfiguredStoreAdminPassword,
  getStoreAdminSessionCookieOptions,
  hashStoreAdminPassword,
  hasConfiguredStoreAdminPassword,
  isHubWorkspace,
  isLocalhostRequest,
  isSupabaseConnectedForStoreAdmin,
  saveStoreAdminPasswordToEnvLocal,
  STORE_ADMIN_LOCKED_COOKIE,
  STORE_ADMIN_SESSION_COOKIE,
  createStoreAdminSessionToken,
  validateNewStoreAdminPassword,
  verifyStoreAdminPasswordValue,
  verifyStoreAdminRequest,
} from '@/lib/store-admin-auth';
import { parseDotEnvFile } from '@/lib/env-status';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const verifyOnly = url.searchParams.get('verify') === '1';
  const session = await verifyStoreAdminRequest(request);

  if (verifyOnly) {
    return NextResponse.json(
      {
        ok: true,
        authenticated: session.authenticated,
        authMethod: session.authMethod || null,
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  }

  const hasPassword = hasConfiguredStoreAdminPassword();
  const hasStoreKeyFallback = !hasPassword && getConfiguredGdrStoreKey().length >= 12;
  const needsInitialSetup =
    !session.authenticated && !hasPassword && isLocalhostRequest(request);

  let configuredEnvLine = '';
  if (session.authenticated) {
    const fileVars = parseDotEnvFile() as Record<string, string>;
    const explicitStorePw = (
      fileVars.STORE_ADMIN_PASSWORD ||
      process.env.STORE_ADMIN_PASSWORD ||
      ''
    ).trim();
    if (explicitStorePw) {
      configuredEnvLine = `STORE_ADMIN_PASSWORD=${explicitStorePw}`;
    }
  }

  const res = NextResponse.json(
    {
      ok: true,
      authenticated: session.authenticated,
      authMethod: session.authMethod || null,
      email: session.email || '',
      hasPassword,
      hasStoreKeyFallback,
      needsInitialSetup,
      isHubWorkspace: isHubWorkspace(),
      supabaseConnected: isSupabaseConnectedForStoreAdmin(),
      ...(session.authenticated ? { configuredEnvLine } : {}),
    },
    { headers: { 'Cache-Control': 'no-store, max-age=0' } }
  );

  if (session.authenticated && session.shouldSetCookie && session.freshToken) {
    res.cookies.set(
      STORE_ADMIN_SESSION_COOKIE,
      session.freshToken,
      getStoreAdminSessionCookieOptions(true)
    );
  }

  return res;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      action?: string;
      mode?: 'password' | 'email';
      email?: string;
      password?: string;
      currentPassword?: string;
      newPassword?: string;
      rememberMe?: boolean;
    };

    const action = (body.action || 'login').trim();

    if (action === 'logout') {
      const res = NextResponse.json({
        ok: true,
        message: '스토어 관리자실이 안전하게 잠금(로그아웃)되었습니다.',
      });
      res.cookies.set(STORE_ADMIN_SESSION_COOKIE, '', {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 0,
        secure: process.env.NODE_ENV === 'production',
      });
      res.cookies.set(STORE_ADMIN_LOCKED_COOKIE, '1', {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 24 * 60 * 60,
        secure: process.env.NODE_ENV === 'production',
      });
      return res;
    }

    if (action === 'setup-initial-password') {
      if (hasConfiguredStoreAdminPassword()) {
        return NextResponse.json(
          { ok: false, error: '이미 스토어 관리자 비밀번호가 설정되어 있습니다.' },
          { status: 400 }
        );
      }
      if (!isLocalhostRequest(request)) {
        return NextResponse.json(
          {
            ok: false,
            error:
              '배포 환경에서는 최초 비밀번호 설정을 브라우저에서 수행할 수 없습니다. .env 또는 Vercel 환경변수 STORE_ADMIN_PASSWORD를 설정해 주세요.',
          },
          { status: 403 }
        );
      }

      const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
      const policyErr = validateNewStoreAdminPassword(newPassword);
      if (policyErr) {
        return NextResponse.json({ ok: false, error: policyErr }, { status: 400 });
      }

      const hashed = hashStoreAdminPassword(newPassword);
      const saved = saveStoreAdminPasswordToEnvLocal(hashed);
      if (!saved.saved) {
        return NextResponse.json(
          { ok: false, error: saved.error || '비밀번호 저장에 실패했습니다.' },
          { status: 500 }
        );
      }

      const token = createStoreAdminSessionToken({
        authMethod: 'password',
        stampBasis: hashed,
      });
      const res = NextResponse.json({
        ok: true,
        authMethod: 'password',
        configuredEnvLine: `STORE_ADMIN_PASSWORD=${hashed}`,
        message: '스토어 관리자실 최초 비밀번호가 안전하게 설정되었습니다.',
      });
      res.cookies.set(
        STORE_ADMIN_SESSION_COOKIE,
        token,
        getStoreAdminSessionCookieOptions(body.rememberMe !== false)
      );
      res.cookies.set(STORE_ADMIN_LOCKED_COOKIE, '', { path: '/', maxAge: 0 });
      return res;
    }

    if (action === 'change-password') {
      const session = await verifyStoreAdminRequest(request);
      if (!session.authenticated) {
        return NextResponse.json(
          { ok: false, error: '스토어 관리자 로그인 후 비밀번호를 변경할 수 있습니다.' },
          { status: 401 }
        );
      }

      const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
      const policyErr = validateNewStoreAdminPassword(newPassword);
      if (policyErr) {
        return NextResponse.json({ ok: false, error: policyErr }, { status: 400 });
      }

      const fileVars = parseDotEnvFile() as Record<string, string>;
      const explicitStorePw = (
        fileVars.STORE_ADMIN_PASSWORD ||
        process.env.STORE_ADMIN_PASSWORD ||
        ''
      ).trim();

      if (explicitStorePw && session.authMethod === 'password') {
        const currentPassword =
          typeof body.currentPassword === 'string' ? body.currentPassword : '';
        if (!currentPassword) {
          return NextResponse.json(
            { ok: false, error: '현재 사용 중인 관리자 비밀번호를 입력해 주세요.' },
            { status: 400 }
          );
        }
        const configuredPw = getConfiguredStoreAdminPassword();
        if (!verifyStoreAdminPasswordValue(currentPassword, configuredPw)) {
          return NextResponse.json(
            { ok: false, error: '현재 비밀번호가 일치하지 않습니다.' },
            { status: 400 }
          );
        }
      }

      const hashed = hashStoreAdminPassword(newPassword);
      const saved = saveStoreAdminPasswordToEnvLocal(hashed);
      const envLine = `STORE_ADMIN_PASSWORD=${hashed}`;

      if (!saved.saved) {
        return NextResponse.json(
          {
            ok: false,
            error: saved.error || '비밀번호를 저장할 수 없습니다.',
            configuredEnvLine: envLine,
          },
          { status: 400 }
        );
      }

      const freshToken = createStoreAdminSessionToken({
        authMethod: 'password',
        stampBasis: hashed,
      });
      const res = NextResponse.json({
        ok: true,
        configuredEnvLine: envLine,
        message: '스토어 관리자 비밀번호가 변경되어 .env.local에 암호화 저장되었습니다.',
      });
      res.cookies.set(
        STORE_ADMIN_SESSION_COOKIE,
        freshToken,
        getStoreAdminSessionCookieOptions(true)
      );
      return res;
    }

    // 기본: login
    const mode = body.mode === 'email' ? 'email' : 'password';
    const result = await authenticateStoreAdmin({
      mode,
      password: typeof body.password === 'string' ? body.password : '',
      email: typeof body.email === 'string' ? body.email : undefined,
      ip: getClientIpFromRequest(request),
    });

    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.error },
        { status: result.status }
      );
    }

    const res = NextResponse.json({
      ok: true,
      authMethod: result.authMethod,
      email: result.email || '',
      message: '스토어 관리자실에 로그인되었습니다.',
    });
    res.cookies.set(
      STORE_ADMIN_SESSION_COOKIE,
      result.token,
      getStoreAdminSessionCookieOptions(body.rememberMe !== false)
    );
    res.cookies.set(STORE_ADMIN_LOCKED_COOKIE, '', { path: '/', maxAge: 0 });
    return res;
  } catch (err) {
    console.error('[POST /api/store-admin-auth]', err);
    return NextResponse.json(
      { ok: false, error: '스토어 관리자 인증 처리 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}

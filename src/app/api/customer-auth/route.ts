import { NextResponse } from 'next/server';
import {
  CUSTOMER_SESSION_COOKIE,
  changeStoreCustomerPassword,
  completeStoreCustomerPasswordReset,
  createCustomerSessionToken,
  getCustomerSessionCookieOptions,
  loginStoreCustomer,
  readCustomerSessionFromRequest,
  registerStoreCustomerWithPassword,
  requestStoreCustomerPasswordReset,
  resolveStoreOrigin,
} from '@/lib/customer-auth';
import { formatPhoneNumber, validatePhoneNumber } from '@/lib/validation';
import {
  getAllDashboardData,
  getCouponDefinition,
  getRawCustomerById,
  getStoreConfig,
  stripSensitiveCustomerFields,
  updateCustomerProfile,
} from '@/lib/data-engine';

export async function GET(request: Request) {
  try {
    const session = readCustomerSessionFromRequest(request);
    if (!session) {
      return NextResponse.json({ authenticated: false });
    }

    const found = await getRawCustomerById(session.customerId);
    if (!found) {
      return NextResponse.json({ authenticated: false });
    }

    const customer = stripSensitiveCustomerFields(found.customer);
    const cleanPhone = (customer.phone || '').replace(/\D/g, '');
    const dash = await getAllDashboardData();
    const orders = dash.orders
      .filter(
        (o) =>
          o.customer_id === customer.id ||
          (cleanPhone.length >= 8 && (o.customer_phone || '').replace(/\D/g, '') === cleanPhone)
      )
      .slice(0, 20);

    const couponDetails = (Array.isArray(customer.coupons) ? customer.coupons : [])
      .map((code) => getCouponDefinition(code))
      .filter(Boolean);

    return NextResponse.json({
      authenticated: true,
      customer,
      couponDetails,
      orders,
    });
  } catch (err) {
    console.error('[GET /api/customer-auth]', err);
    return NextResponse.json({ authenticated: false });
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const action = typeof body.action === 'string' ? body.action.trim() : '';

    if (action === 'logout') {
      const res = NextResponse.json({ ok: true, message: '로그아웃되었습니다.' });
      res.cookies.set(CUSTOMER_SESSION_COOKIE, '', {
        ...getCustomerSessionCookieOptions(),
        maxAge: 0,
      });
      return res;
    }

    if (action === 'register') {
      const resData = await registerStoreCustomerWithPassword({
        name: String(body.name || ''),
        phone: String(body.phone || ''),
        email: String(body.email || ''),
        password: String(body.password || ''),
        gender:
          body.gender === 'male' || body.gender === 'female' ? body.gender : '',
        birth_date: typeof body.birth_date === 'string' ? body.birth_date.trim() || null : null,
        marketing_consent: body.marketing_consent !== false,
      });

      if (!resData.ok) {
        return NextResponse.json({ error: resData.error }, { status: resData.status });
      }

      const res = NextResponse.json({
        ok: true,
        customer: resData.customer,
        mode: resData.mode,
        message: resData.message,
      });
      res.cookies.set(CUSTOMER_SESSION_COOKIE, resData.token, getCustomerSessionCookieOptions());
      return res;
    }

    if (action === 'login') {
      const rememberMe = body.rememberMe !== false;
      const resData = await loginStoreCustomer({
        identifier: String(body.identifier || ''),
        password: String(body.password || ''),
      });

      if (!resData.ok) {
        return NextResponse.json({ error: resData.error }, { status: resData.status });
      }

      const res = NextResponse.json({
        ok: true,
        customer: resData.customer,
        message: `${resData.customer.name}님 환영합니다!`,
      });
      res.cookies.set(
        CUSTOMER_SESSION_COOKIE,
        resData.token,
        getCustomerSessionCookieOptions(rememberMe)
      );
      return res;
    }

    if (action === 'change-password') {
      const session = readCustomerSessionFromRequest(request);
      if (!session) {
        return NextResponse.json(
          { error: '로그인이 필요한 기능입니다.' },
          { status: 401 }
        );
      }

      const result = await changeStoreCustomerPassword({
        session,
        newPassword: String(body.newPassword || ''),
      });
      if (!result.ok) {
        return NextResponse.json({ error: result.error }, { status: result.status });
      }
      return NextResponse.json({ ok: true, message: result.message });
    }

    if (action === 'update-profile') {
      const session = readCustomerSessionFromRequest(request);
      if (!session) {
        return NextResponse.json(
          { error: '로그인이 필요한 기능입니다.' },
          { status: 401 }
        );
      }

      const safeName = String(body.name || '').trim();
      if (!safeName) {
        return NextResponse.json({ error: '이름을 입력해 주세요.' }, { status: 400 });
      }

      const rawPhone = typeof body.phone === 'string' ? body.phone.trim() : '';
      let nextPhone: string | undefined;
      if (rawPhone) {
        const formatted = formatPhoneNumber(rawPhone);
        if (!validatePhoneNumber(formatted)) {
          return NextResponse.json(
            { error: '올바른 전화번호 형식이 아닙니다. (예: 010-0000-0000)' },
            { status: 400 }
          );
        }
        nextPhone = formatted;
      }

      const updated = await updateCustomerProfile(session.customerId, {
        name: safeName,
        ...(nextPhone ? { phone: nextPhone } : {}),
        email: typeof body.email === 'string' ? body.email.trim().toLowerCase() : undefined,
        gender:
          body.gender === 'male' || body.gender === 'female' ? body.gender : '',
        birth_date: typeof body.birth_date === 'string' ? body.birth_date.trim() || null : undefined,
        marketing_consent: body.marketing_consent !== false,
      });

      if (!updated) {
        return NextResponse.json({ error: '회원 정보를 찾을 수 없습니다.' }, { status: 404 });
      }

      const res = NextResponse.json({
        ok: true,
        customer: updated,
        message: '회원정보가 성공적으로 수정되었습니다.',
      });
      const refreshedToken = createCustomerSessionToken({
        customerId: updated.id,
        userId: updated.user_id || session.userId || null,
        phone: updated.phone,
        email: updated.email || session.email,
      });
      res.cookies.set(
        CUSTOMER_SESSION_COOKIE,
        refreshedToken,
        getCustomerSessionCookieOptions(true)
      );
      return res;
    }

    if (action === 'forgot-password') {
      const config = await getStoreConfig();
      const origin = resolveStoreOrigin(request.headers);
      const result = await requestStoreCustomerPasswordReset({
        email: String(body.email || ''),
        origin,
        brandName: config.brand.name,
      });

      if (!result.ok) {
        return NextResponse.json(
          { error: result.error || result.message },
          { status: 400 }
        );
      }
      return NextResponse.json(result);
    }

    if (action === 'reset-password-with-token') {
      const result = await completeStoreCustomerPasswordReset({
        tokenHash: typeof body.tokenHash === 'string' ? body.tokenHash : '',
        accessToken: typeof body.accessToken === 'string' ? body.accessToken : '',
        newPassword: String(body.newPassword || ''),
      });

      if (!result.ok) {
        return NextResponse.json({ error: result.error }, { status: result.status });
      }
      return NextResponse.json({ ok: true, message: result.message });
    }

    return NextResponse.json({ error: '지원하지 않는 요청입니다.' }, { status: 400 });
  } catch (err) {
    console.error('[POST /api/customer-auth]', err);
    return NextResponse.json(
      { error: '단골 인증 처리 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}

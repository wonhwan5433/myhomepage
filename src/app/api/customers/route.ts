import { NextResponse } from 'next/server';
import {
  adminResetStoreCustomerPassword,
  resolveStoreOrigin,
} from '@/lib/customer-auth';
import {
  deleteCustomCouponDefinition,
  deleteCustomers,
  getAllCouponDefinitions,
  getAllDashboardData,
  getCustomCouponDefinitions,
  getStoreConfig,
  lookupCustomerBenefitByPhone,
  markCustomersContacted,
  registerCustomerOrUpsert,
  saveCustomCouponDefinition,
  updateCustomerProfile,
} from '@/lib/data-engine';
import {
  requireStoreAdminResponse,
  verifyCrmPackServerAccess,
} from '@/lib/store-admin-auth';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    if (searchParams.get('catalog') === '1') {
      return NextResponse.json({
        ok: true,
        coupons: getAllCouponDefinitions(),
        customCoupons: getCustomCouponDefinitions(),
      });
    }

    const phoneParam = searchParams.get('phone');
    if (phoneParam) {
      const benefit = await lookupCustomerBenefitByPhone(phoneParam);
      return NextResponse.json({ ok: true, benefit });
    }

    const auth = await requireStoreAdminResponse(request);
    if (!auth.ok) return auth.response;

    const data = await getAllDashboardData();
    return NextResponse.json({
      ok: true,
      mode: data.mode,
      customers: data.customers,
      orders: data.orders,
      logs: data.crmLogs,
    });
  } catch (err) {
    console.error('[GET /api/customers]', err);
    return NextResponse.json(
      { error: '고객 정보를 조회하는 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireStoreAdminResponse(request);
    if (!auth.ok) return auth.response;

    const body = await request.json();

    if (body.action === 'admin-reset-customer-password') {
      const customerId = typeof body.customerId === 'string' ? body.customerId.trim() : '';
      const mode = body.mode === 'email' ? 'email' : 'direct';
      const newPassword =
        typeof body.newPassword === 'string' ? body.newPassword : undefined;
      if (!customerId) {
        return NextResponse.json({ error: '고객 ID가 필요합니다.' }, { status: 400 });
      }
      const config = await getStoreConfig();
      const result = await adminResetStoreCustomerPassword({
        customerId,
        mode,
        newPassword,
        origin: resolveStoreOrigin(request.headers),
        brandName: config.brand.name,
      });
      if (!result.ok) {
        return NextResponse.json({ error: result.error }, { status: result.status });
      }
      return NextResponse.json(result);
    }

    if (body.action === 'upsert-coupon') {
      const tierGuard = await verifyCrmPackServerAccess(request, auth.session.storeKey, {
        requireV2: true,
      });
      if (!tierGuard.ok) return tierGuard.response;

      const code = String(body.code || '')
        .trim()
        .toUpperCase()
        .replace(/\s+/g, '');
      const label = String(body.label || '').trim();
      const discount = Math.max(0, Number(body.discount || 0));
      if (!code || !label) {
        return NextResponse.json(
          { error: '쿠폰 코드와 쿠폰 이름을 모두 입력해 주세요.' },
          { status: 400 }
        );
      }
      const customCoupons = saveCustomCouponDefinition({ code, label, discount });
      return NextResponse.json({ ok: true, customCoupons });
    }

    if (body.action === 'delete-coupon') {
      const tierGuard = await verifyCrmPackServerAccess(request, auth.session.storeKey, {
        requireV2: true,
      });
      if (!tierGuard.ok) return tierGuard.response;

      const code = String(body.code || '').trim();
      if (!code) {
        return NextResponse.json({ error: '삭제할 쿠폰 코드가 필요합니다.' }, { status: 400 });
      }
      const customCoupons = deleteCustomCouponDefinition(code);
      return NextResponse.json({ ok: true, customCoupons });
    }

    // CSV/엑셀 일괄 등록 지원
    if (Array.isArray(body.users)) {
      let count = 0;
      for (const u of body.users) {
        if (!u?.name?.trim() || !u?.phone?.trim()) continue;
        await registerCustomerOrUpsert({
          name: String(u.name).trim(),
          phone: String(u.phone).trim(),
          email: u.email ? String(u.email).trim() : '',
          gender: u.gender === 'male' || u.gender === 'female' ? u.gender : '',
          birth_date: u.birth_date ? String(u.birth_date).trim() : null,
          marketing_consent: u.marketing_consent !== false,
          purchase_count: Number(u.purchase_count || 0),
          total_spent: Number(u.total_spent || 0),
          points: u.points !== undefined ? Number(u.points) : undefined,
          stamps: u.stamps !== undefined ? Number(u.stamps) : undefined,
          tags: Array.isArray(u.tags) ? u.tags.map(String) : undefined,
          memo: u.memo ? String(u.memo) : '엑셀/CSV 일괄 등록 고객',
        });
        count += 1;
      }
      return NextResponse.json({
        success: true,
        count,
        message: `총 ${count}명의 고객 정보가 성공적으로 반영되었습니다!`,
      });
    }

    const {
      name,
      phone,
      email,
      gender,
      birth_date,
      marketing_consent,
      purchase_count,
      total_spent,
      memo,
      tags,
      points,
      stamps,
      points_delta,
      stamps_delta,
      coupons,
      avg_cycle_days,
      grantWelcomeBenefit,
    } = body as {
      name?: string;
      phone?: string;
      email?: string;
      gender?: 'male' | 'female' | '' | null;
      birth_date?: string | null;
      marketing_consent?: boolean;
      purchase_count?: number;
      total_spent?: number;
      memo?: string;
      tags?: string[];
      points?: number;
      stamps?: number;
      points_delta?: number;
      stamps_delta?: number;
      coupons?: string[];
      avg_cycle_days?: number | null;
      grantWelcomeBenefit?: boolean;
    };

    if (!name?.trim() || !phone?.trim()) {
      return NextResponse.json(
        { error: '이름과 휴대폰 번호를 모두 입력해 주세요.' },
        { status: 400 }
      );
    }

    const result = await registerCustomerOrUpsert({
      name: name.trim(),
      phone: phone.trim(),
      email: email?.trim(),
      gender: gender === 'male' || gender === 'female' ? gender : '',
      birth_date: birth_date?.trim() || null,
      marketing_consent: marketing_consent ?? true,
      purchase_count: purchase_count !== undefined ? Number(purchase_count) : undefined,
      total_spent: total_spent !== undefined ? Number(total_spent) : undefined,
      memo,
      tags,
      points: points !== undefined ? Number(points) : undefined,
      stamps: stamps !== undefined ? Number(stamps) : undefined,
      points_delta: points_delta !== undefined ? Number(points_delta) : undefined,
      stamps_delta: stamps_delta !== undefined ? Number(stamps_delta) : undefined,
      coupons,
      avg_cycle_days: avg_cycle_days !== undefined ? avg_cycle_days : undefined,
      grantWelcomeBenefit,
    });

    return NextResponse.json({
      success: true,
      ...result,
      message: `${result.customer.name} 고객님의 단골 회원 등록이 정상적으로 완료되었습니다!`,
    });
  } catch (err) {
    console.error('[POST /api/customers]', err);
    const msg = err instanceof Error ? err.message : '고객 등록 중 오류가 발생했습니다.';
    const isLimitOrBlock = msg.includes('한도') || msg.includes('정지') || msg.includes('50명');
    return NextResponse.json(
      { error: msg },
      { status: isLimitOrBlock ? 403 : 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireStoreAdminResponse(request);
    if (!auth.ok) return auth.response;

    const body = await request.json();

    if (Array.isArray(body.grantCouponIds) && typeof body.couponCode === 'string') {
      const tierGuard = await verifyCrmPackServerAccess(request, auth.session.storeKey, {
        requireV2: true,
      });
      if (!tierGuard.ok) return tierGuard.response;

      await markCustomersContacted(
        body.grantCouponIds.map(String),
        body.couponCode
      );
      return NextResponse.json({ success: true });
    }

    if (body.grantLog) {
      const tierGuard = await verifyCrmPackServerAccess(request, auth.session.storeKey, {
        requireV2: true,
      });
      if (!tierGuard.ok) return tierGuard.response;
    }

    const { id, ...patch } = body as {
      id?: string;
      name?: string;
      phone?: string;
      email?: string;
      gender?: 'male' | 'female' | '' | null;
      birth_date?: string | null;
      marketing_consent?: boolean;
      purchase_count?: number;
      total_spent?: number;
      memo?: string;
      tags?: string[];
      points?: number;
      stamps?: number;
      avg_cycle_days?: number | null;
      coupons?: string[];
      last_contacted_at?: string | null;
      grantLog?: { title: string; message: string; couponCode?: string };
    };

    if (!id) {
      return NextResponse.json({ error: '수정할 고객 ID가 필요합니다.' }, { status: 400 });
    }

    const updated = await updateCustomerProfile(id, patch);
    if (!updated) {
      return NextResponse.json({ error: '해당 고객을 찾을 수 없습니다.' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      customer: updated,
      message: `${updated.name} 고객님의 정보가 수정되었습니다.`,
    });
  } catch (err) {
    console.error('[PATCH /api/customers]', err);
    return NextResponse.json(
      { error: '고객 정보 수정 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireStoreAdminResponse(request);
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const idsParam = searchParams.get('ids') || '';
    const ids = idsParam
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (ids.length === 0) {
      return NextResponse.json({ error: '삭제할 고객을 선택해 주세요.' }, { status: 400 });
    }

    const deletedCount = await deleteCustomers(ids);
    return NextResponse.json({
      success: true,
      deletedCount,
      message: `${deletedCount}명의 고객이 삭제되었습니다.`,
    });
  } catch (err) {
    console.error('[DELETE /api/customers]', err);
    return NextResponse.json(
      { error: '고객 삭제 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}

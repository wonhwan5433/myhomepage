import fs from 'fs';
import path from 'path';
import { NextResponse } from 'next/server';
import {
  getGdrWalletSummary,
  getStoreConfig,
  readGdrEnvConfig,
  saveGdrMembershipKeyToEnvLocal,
} from '@/lib/data-engine';
import { requireStoreAdminResponse } from '@/lib/store-admin-auth';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requireStoreAdminResponse(request);
  if (!auth.ok) return auth.response;

  const origin = new URL(request.url).origin;
  let sessionStoreKey = auth.session.storeKey || '';

  const cookieHeader = request.headers.get('cookie') || '';
  if (!sessionStoreKey && cookieHeader.includes('sb-')) {
    try {
      const sessionRes = await fetch(`${origin}/api/auth/session`, {
        headers: { cookie: cookieHeader },
        cache: 'no-store',
        signal: AbortSignal.timeout(2500),
      });
      if (sessionRes.ok) {
        const sessionData = await sessionRes.json();
        if (sessionData?.authenticated && sessionData?.store?.store_key) {
          sessionStoreKey = String(sessionData.store.store_key).trim();
        }
      }
    } catch {
      // 독립 분양 폴더 등 /api/auth/session 미존재 시 기본 .env.local 키 사용
    }
  }

  const [wallet, storeCfg] = await Promise.all([
    getGdrWalletSummary(origin, sessionStoreKey || undefined),
    getStoreConfig(),
  ]);
  const envCfg = readGdrEnvConfig(origin);
  return NextResponse.json(
    {
      ...wallet,
      storeKey: wallet.storeKey || sessionStoreKey || envCfg.storeKey,
      brandName: storeCfg.brand.name,
    },
    {
      headers: {
        'Cache-Control': 'no-store, max-age=0',
      },
    }
  );
}

export async function POST(request: Request) {
  try {
    const auth = await requireStoreAdminResponse(request);
    if (!auth.ok) return auth.response;

    const origin = new URL(request.url).origin;
    const body = (await request.json()) as {
      storeKey?: string;
      hubUrl?: string;
      ownerName?: string;
      ownerPhone?: string;
    };
    const isLocalInstructor = fs.existsSync(
      path.join(process.cwd(), 'src', 'data', 'mock-gdr-hub.json')
    );
    const effectiveHub =
      body.hubUrl?.trim() || (isLocalInstructor ? origin : 'https://my-gadoory.vercel.app');

    // 성함 · 연락처 기반 자동 연결 지원 (키 복사/입력 불필요)
    if (body.ownerName?.trim() && body.ownerPhone?.trim()) {
      const verifyRes = await fetch(`${effectiveHub}/api/gdr/v1`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'verify-student',
          owner_name: body.ownerName.trim(),
          owner_phone: body.ownerPhone.trim(),
        }),
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
      });
      const verifyData = await verifyRes.json();
      if (!verifyRes.ok || !verifyData?.ok || !verifyData?.storeKey) {
        return NextResponse.json(
          {
            ok: false,
            message:
              verifyData?.error ||
              '등록된 사용자 명단에서 일치하는 매장을 찾지 못했습니다. 스튜디오에서 발급받은 스토어 인증키(gdr_live_...)를 직접 입력하거나 수퍼관리자에게 문의해 주세요.',
          },
          { status: verifyRes.status || 404 }
        );
      }

      saveGdrMembershipKeyToEnvLocal(verifyData.storeKey, effectiveHub, { allowOnHub: false });
      const wallet = await getGdrWalletSummary(origin);
      return NextResponse.json({
        ok: true,
        ...wallet,
        storeKey: verifyData.storeKey,
        message: wallet.isUnlocked
          ? `✅ [${verifyData.store?.store_name || '내 매장'}] CRM 팩 연결이 확인되었습니다!`
          : '⚠️ 매장은 연결되었으나 현재 이용 기간 종료 또는 차단 상태입니다. 중간계에 연락해 주세요.',
      });
    }

    const nextKey = typeof body.storeKey === 'string' ? body.storeKey.trim() : '';

    if (nextKey) {
      const verifyRes = await fetch(`${effectiveHub}/api/gdr/v1`, {
        method: 'GET',
        headers: { 'x-gdr-store-key': nextKey },
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
      });
      const verifyData = await verifyRes.json().catch(() => null);
      if (!verifyRes.ok || !verifyData?.ok || !verifyData?.store) {
        return NextResponse.json(
          {
            ok: false,
            message:
              verifyData?.error ||
              '유효하지 않은 CRM 팩 인증키입니다. 중간계에서 전달받은 키를 다시 확인해 주세요.',
          },
          { status: 400 }
        );
      }
    }

    saveGdrMembershipKeyToEnvLocal(nextKey, effectiveHub, { allowOnHub: false });
    const wallet = await getGdrWalletSummary(origin);

    return NextResponse.json({
      ok: true,
      ...wallet,
      storeKey: nextKey,
      message: nextKey
        ? wallet.isUnlocked
          ? '✅ CRM 팩 인증키가 정상 연결되어 잠금이 해제되었습니다!'
          : '⚠️ 인증키는 연결되었으나 현재 이용 기간 종료 또는 차단 상태입니다. 중간계에 승인을 요청해 주세요.'
        : '사용자 인증 키가 해제되었습니다.',
    });
  } catch (err) {
    console.error('[POST /api/gdr/wallet]', err);
    return NextResponse.json(
      { ok: false, message: '멤버십 코드 저장 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}

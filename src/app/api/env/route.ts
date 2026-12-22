import fs from 'fs';
import path from 'path';
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { SolapiMessageService } from 'solapi';
import {
  getEffectiveEnvKeys,
  getEnvStatusSummary,
  isMaskedPlaceholder,
  maskSecretEnvKeys,
  writeEnvLocalFile,
} from '@/lib/env-status';
import { EnvKeysConfig } from '@/types/store';

export async function GET() {
  const status = getEnvStatusSummary();
  const keys = maskSecretEnvKeys(getEffectiveEnvKeys());

  let schemaSql = '';
  try {
    const sqlPath = path.join(process.cwd(), 'supabase', 'schema.sql');
    if (fs.existsSync(sqlPath)) {
      schemaSql = fs.readFileSync(sqlPath, 'utf-8');
    }
  } catch {
    // ignore
  }

  return NextResponse.json({
    status,
    keys,
    schemaSql,
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { action } = body as { action?: string };

    // 1) Supabase 연결 실시간 핑 테스트
    if (action === 'test-supabase') {
      const { url, serviceKey } = body as { url?: string; serviceKey?: string };
      const resolvedServiceKey = isMaskedPlaceholder(serviceKey)
        ? getEffectiveEnvKeys().SUPABASE_SERVICE_ROLE_KEY
        : serviceKey?.trim() || '';
      if (!url || !url.startsWith('http') || !resolvedServiceKey) {
        return NextResponse.json(
          { ok: false, message: 'Supabase URL과 Service Role Key를 모두 입력해 주세요.' },
          { status: 400 }
        );
      }
      const client = createClient(url.trim(), resolvedServiceKey, {
        auth: { persistSession: false },
      });
      const { error } = await client.from('profiles').select('id').limit(1);
      if (error) {
        // 연결 자체는 성공했으나 테이블만 아직 없는 경우 판별
        if (
          error.message.includes('relation') ||
          error.message.includes('does not exist') ||
          error.code === '42P01' ||
          error.code === 'PGRST205'
        ) {
          return NextResponse.json({
            ok: true,
            needsSchema: true,
            message:
              '🟢 Supabase 금고 접속 성공! (단, 아직 장부 테이블이 없으니 아래 [SQL 복사] 버튼으로 테이블을 만들어주세요.)',
          });
        }
        return NextResponse.json(
          { ok: false, message: `연결 실패: ${error.message}` },
          { status: 400 }
        );
      }

      return NextResponse.json({
        ok: true,
        needsSchema: false,
        message: '🟢 완벽합니다! Supabase 금고 및 고객 장부 테이블까지 모두 정상 연결되었습니다.',
      });
    }

    // 2) 솔라피 내 휴대폰 테스트 문자 발송
    if (action === 'test-solapi') {
      const { apiKey, apiSecret, senderPhone, targetPhone, brandName } = body as {
        apiKey?: string;
        apiSecret?: string;
        senderPhone?: string;
        targetPhone?: string;
        brandName?: string;
      };
      const resolvedSecret = isMaskedPlaceholder(apiSecret)
        ? getEffectiveEnvKeys().SOLAPI_API_SECRET
        : apiSecret?.trim() || '';
      if (!apiKey || !resolvedSecret || !senderPhone) {
        return NextResponse.json(
          { ok: false, message: '솔라피 API Key, Secret, 발신번호 3가지를 모두 입력해 주세요.' },
          { status: 400 }
        );
      }
      const cleanFrom = senderPhone.replace(/[^0-9]/g, '');
      const cleanTo = (targetPhone || senderPhone).replace(/[^0-9]/g, '');

      const service = new SolapiMessageService(apiKey.trim(), resolvedSecret);
      await service.send({
        to: cleanTo,
        from: cleanFrom,
        text: `[${brandName || '내 자사몰'}] 축하합니다 사장님! 단골 문자 CRM 엔진이 성공적으로 개통되었습니다.`,
      });

      return NextResponse.json({
        ok: true,
        message: `🟢 ${cleanTo} 번호로 테스트 문자를 발송했습니다! 휴대폰을 확인해 보세요.`,
      });
    }

    // 3) .env.local 파일 자동 생성 및 저장
    const keysInput = (body.keys || {}) as Partial<EnvKeysConfig>;
    const saved = writeEnvLocalFile(keysInput);
    const status = getEnvStatusSummary();

    return NextResponse.json({
      ok: true,
      keys: maskSecretEnvKeys(saved),
      status,
      message:
        '🎉 .env.local 시동 파일이 프로젝트에 자동 생성되었습니다! 이제 입력하신 키로 실전 작동합니다.',
    });
  } catch (err: unknown) {
    console.error('[POST /api/env]', err);
    const msg = err instanceof Error ? err.message : '시동 키 처리 중 오류가 발생했습니다.';
    return NextResponse.json({ ok: false, message: msg }, { status: 500 });
  }
}


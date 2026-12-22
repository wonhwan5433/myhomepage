import { NextResponse } from 'next/server';
import { getStoreConfig } from '@/lib/data-engine';
import { generateLlmsTxt } from '@/components/admin/crm/crm-geo-intelligence';

export const dynamic = 'force-dynamic';

export async function GET() {
  const config = await getStoreConfig();
  const content = generateLlmsTxt(config);

  return new NextResponse(content, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store, max-age=0',
    },
  });
}

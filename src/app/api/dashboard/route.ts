import { NextResponse } from 'next/server';
import { getAllDashboardData, getStoreConfig } from '@/lib/data-engine';
import { getEnvStatusSummary } from '@/lib/env-status';
import { requireStoreAdminResponse } from '@/lib/store-admin-auth';

export async function GET(request: Request) {
  const auth = await requireStoreAdminResponse(request);
  if (!auth.ok) return auth.response;

  const [dashboard, storeConfig] = await Promise.all([
    getAllDashboardData(),
    getStoreConfig(),
  ]);
  const envStatus = getEnvStatusSummary();

  return NextResponse.json({
    ...dashboard,
    envStatus,
    brandName: storeConfig.brand.name,
    primaryColor: storeConfig.brand.primaryColor,
  });
}


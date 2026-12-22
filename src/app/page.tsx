import React from 'react';
import { getStoreConfig } from '@/lib/data-engine';
import StorefrontStudio from '@/components/store/StorefrontStudio';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const initialConfig = await getStoreConfig();
  return <StorefrontStudio initialConfig={initialConfig} />;
}

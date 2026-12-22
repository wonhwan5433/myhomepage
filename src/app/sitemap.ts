import type { MetadataRoute } from 'next';
import { getStoreConfig } from '@/lib/data-engine';
import { normalizeSiteUrl } from '@/components/admin/crm/crm-geo-intelligence';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const config = await getStoreConfig();
  const siteUrl = normalizeSiteUrl(config.geo?.siteUrl);
  const now = new Date();

  const productUrls: MetadataRoute.Sitemap = (config.products || []).map((p) => ({
    url: `${siteUrl}/#product-${encodeURIComponent(p.id)}`,
    lastModified: now,
    changeFrequency: 'weekly',
    priority: 0.8,
  }));

  return [
    {
      url: `${siteUrl}/`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 1.0,
    },
    {
      url: `${siteUrl}/llms.txt`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    ...productUrls,
  ];
}

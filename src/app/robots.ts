import type { MetadataRoute } from 'next';
import { getStoreConfig } from '@/lib/data-engine';
import { normalizeSiteUrl } from '@/components/admin/crm/crm-geo-intelligence';

export const dynamic = 'force-dynamic';

export default async function robots(): Promise<MetadataRoute.Robots> {
  const config = await getStoreConfig();
  const siteUrl = normalizeSiteUrl(config.geo?.siteUrl);

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/admin01', '/admin01/', '/api/'],
      },
      {
        userAgent: [
          'GPTBot',
          'OAI-SearchBot',
          'ChatGPT-User',
          'ClaudeBot',
          'PerplexityBot',
          'Google-Extended',
          'Bingbot',
          'Yeti',
        ],
        allow: '/',
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}

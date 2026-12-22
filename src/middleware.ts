import { NextRequest, NextResponse } from 'next/server';

const ALLOWED_BOTS_RE =
  /GPTBot|OAI-SearchBot|ChatGPT-User|ClaudeBot|PerplexityBot|Google-Extended|Googlebot|Bingbot|Yeti/i;

const BLOCKED_CLONER_UA_RE =
  /HTTrack|WebCopier|Teleport|SiteSucker|Offline Explorer|WebZIP|Website Quester|BlackWidow|CyotekWebCopy|Pavuk|Scrapy|wget\//i;

const NOINDEX_PREFIXES = [
  '/admin01',
  '/admin1234',
  '/studio',
  '/account',
  '/login',
  '/signup',
  '/forgot-password',
  '/update-password',
  '/customer-reset-password',
  '/api',
];

interface RateLimitRule {
  prefix: string;
  methods?: string[];
  limit: number;
  windowMs: number;
}

const RATE_LIMIT_RULES: RateLimitRule[] = [
  { prefix: '/api/super-admin', limit: 25, windowMs: 5 * 60 * 1000 },
  { prefix: '/api/store-admin-auth', methods: ['POST'], limit: 20, windowMs: 5 * 60 * 1000 },
  { prefix: '/api/customer-auth', methods: ['POST'], limit: 35, windowMs: 5 * 60 * 1000 },
  { prefix: '/api/project-folder', methods: ['POST'], limit: 12, windowMs: 10 * 60 * 1000 },
  { prefix: '/api/gdr/v1', limit: 60, windowMs: 60 * 1000 },
  { prefix: '/api/presets', limit: 50, windowMs: 60 * 1000 },
];

const rateMap = new Map<string, number[]>();

function getClientIp(req: NextRequest): string {
  const xff = req.headers.get('x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return '127.0.0.1';
}

function pruneRateMap(now: number) {
  if (rateMap.size <= 2000) return;
  for (const [key, timestamps] of rateMap.entries()) {
    if (timestamps.length === 0 || now - timestamps[timestamps.length - 1] > 15 * 60 * 1000) {
      rateMap.delete(key);
    }
    if (rateMap.size <= 1500) break;
  }
}

function checkRateLimit(
  ip: string,
  rule: RateLimitRule,
  now: number
): { limited: boolean; retryAfterSec: number } {
  const key = `${ip}::${rule.prefix}`;
  const cutoff = now - rule.windowMs;
  const existing = rateMap.get(key) || [];
  const valid = existing.filter((ts) => ts > cutoff);

  if (valid.length >= rule.limit) {
    const oldest = valid[0] || now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + rule.windowMs - now) / 1000));
    rateMap.set(key, valid);
    return { limited: true, retryAfterSec };
  }

  valid.push(now);
  rateMap.set(key, valid);
  pruneRateMap(now);
  return { limited: false, retryAfterSec: 0 };
}

export async function middleware(request: NextRequest) {
  const ua = request.headers.get('user-agent') || '';

  // 8대 공인 AI 검색/GEO 봇은 robots.ts 전략에 맞춰 통과, 오프라인 사이트 복제기만 차단
  if (ua && !ALLOWED_BOTS_RE.test(ua) && BLOCKED_CLONER_UA_RE.test(ua)) {
    return NextResponse.json(
      { ok: false, message: 'Automated site mirroring is prohibited.' },
      { status: 403 }
    );
  }

  const { pathname } = request.nextUrl;
  const method = request.method.toUpperCase();
  const now = Date.now();

  for (const rule of RATE_LIMIT_RULES) {
    if (pathname === rule.prefix || pathname.startsWith(`${rule.prefix}/`)) {
      if (rule.methods && !rule.methods.includes(method)) continue;
      const ip = getClientIp(request);
      const result = checkRateLimit(ip, rule, now);
      if (result.limited) {
        return NextResponse.json(
          { ok: false, message: '요청이 너무 빠릅니다. 잠시 후 다시 시도해 주세요.' },
          {
            status: 429,
            headers: {
              'Retry-After': String(result.retryAfterSec),
            },
          }
        );
      }
    }
  }

  const response = NextResponse.next();

  if (NOINDEX_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
    response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet');
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|woff2?)$).*)',
  ],
};

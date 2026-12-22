-- ============================================================================
-- [My Gadoory] 자영업자 턴키 자사몰 + 고객 DB + 문자 CRM + 팝업/게시판/통계 원클릭 SQL
-- 사용법: Supabase 대시보드 -> SQL Editor -> 새 쿼리에 전체 붙여넣기 후 [Run] 클릭!
-- ============================================================================

-- 1. 고객 장부 테이블 (profiles)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  email TEXT,
  gender TEXT DEFAULT '',
  birth_date TEXT,
  marketing_consent BOOLEAN NOT NULL DEFAULT true,
  purchase_count INTEGER NOT NULL DEFAULT 0,
  total_spent BIGINT NOT NULL DEFAULT 0,
  last_order_at TIMESTAMPTZ,
  memo TEXT DEFAULT '',
  role TEXT NOT NULL DEFAULT 'customer',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. 주문 및 결제 내역 테이블 (orders)
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT NOT NULL UNIQUE,
  customer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  shipping_address TEXT DEFAULT '',
  product_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  amount BIGINT NOT NULL,
  payment_key TEXT,
  payment_method TEXT DEFAULT 'CARD',
  status TEXT NOT NULL DEFAULT 'PAID',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. 단골 문자 CRM 발송 기록 테이블 (crm_logs)
CREATE TABLE IF NOT EXISTS public.crm_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  segment_name TEXT NOT NULL,
  message TEXT NOT NULL,
  recipient_count INTEGER NOT NULL DEFAULT 0,
  is_simulation BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. 이벤트·공지 팝업 테이블 (popups)
CREATE TABLE IF NOT EXISTS public.popups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  badge TEXT NOT NULL DEFAULT 'EVENT',
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  image_url TEXT DEFAULT '',
  button_text TEXT DEFAULT '자세히 보기',
  link_url TEXT DEFAULT '#products',
  theme TEXT NOT NULL DEFAULT 'light',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. 통합 게시판 테이블 - 공지 · 문의 · 자유게시판 · 포토리뷰 (board_posts)
CREATE TABLE IF NOT EXISTS public.board_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type TEXT NOT NULL DEFAULT 'notice', -- 'notice' | 'inquiry' | 'free' | 'review'
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  author_name TEXT NOT NULL DEFAULT '사장님',
  author_phone TEXT DEFAULT '',
  is_pinned BOOLEAN NOT NULL DEFAULT false,
  reply_content TEXT,
  replied_at TIMESTAMPTZ,
  views INTEGER NOT NULL DEFAULT 0,
  likes INTEGER NOT NULL DEFAULT 0,
  comments JSONB NOT NULL DEFAULT '[]'::jsonb,
  image_url TEXT DEFAULT '',
  rating INTEGER DEFAULT 5,
  product_name TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. 방문 및 상품클릭 통계 테이블 (daily_metrics & product_clicks)
CREATE TABLE IF NOT EXISTS public.daily_metrics (
  date TEXT PRIMARY KEY,
  visitors INTEGER NOT NULL DEFAULT 0,
  page_views INTEGER NOT NULL DEFAULT 0,
  mobile INTEGER NOT NULL DEFAULT 0,
  desktop INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.product_clicks (
  product_id TEXT PRIMARY KEY,
  clicks INTEGER NOT NULL DEFAULT 0
);

-- 7. 가게 설정 클라우드 백업 테이블 (store_settings)
CREATE TABLE IF NOT EXISTS public.store_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  config JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 인덱스 생성
CREATE INDEX IF NOT EXISTS idx_profiles_phone ON public.profiles(phone);
CREATE INDEX IF NOT EXISTS idx_profiles_purchase_count ON public.profiles(purchase_count DESC);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON public.orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_board_posts_created_at ON public.board_posts(created_at DESC);

-- ============================================================================
-- 8. [GDR 본진 전용] 수강생 멤버십 대장 (gdr_stores) & 월간 이벤트 · 마케팅 뉴스 테이블
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.gdr_stores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  store_code TEXT NOT NULL UNIQUE,           -- 예: a1, a2, a3
  store_name TEXT NOT NULL,
  category TEXT DEFAULT '',
  owner_name TEXT NOT NULL DEFAULT '사용자',
  owner_phone TEXT NOT NULL DEFAULT '',
  owner_email TEXT DEFAULT '',
  birth_date TEXT DEFAULT '',
  gender TEXT DEFAULT '',
  marketing_consent BOOLEAN NOT NULL DEFAULT true,
  store_key TEXT NOT NULL UNIQUE,            -- 사용자 멤버십 코드 (gdr_live_...)
  cohort TEXT DEFAULT 'CRM Pack v1.0',       -- 버전/메모
  start_date TEXT DEFAULT '',                -- 이용 시작일 (YYYY-MM-DD)
  end_date TEXT DEFAULT '',                  -- 이용 종료일 (YYYY-MM-DD)
  plan TEXT NOT NULL DEFAULT 'standard',
  monthly_fee INTEGER NOT NULL DEFAULT 0,
  customer_limit INTEGER NOT NULL DEFAULT 999999,
  sms_credits INTEGER NOT NULL DEFAULT 0,
  daily_sms_limit INTEGER NOT NULL DEFAULT 500,
  status TEXT NOT NULL DEFAULT 'active',     -- 'active' | 'suspended'
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.gdr_stores ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.gdr_stores ADD COLUMN IF NOT EXISTS birth_date TEXT DEFAULT '';
ALTER TABLE public.gdr_stores ADD COLUMN IF NOT EXISTS gender TEXT DEFAULT '';
ALTER TABLE public.gdr_stores ADD COLUMN IF NOT EXISTS marketing_consent BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.gdr_stores ADD COLUMN IF NOT EXISTS cohort TEXT DEFAULT 'CRM Pack v1.0';
ALTER TABLE public.gdr_stores ADD COLUMN IF NOT EXISTS start_date TEXT DEFAULT '';
ALTER TABLE public.gdr_stores ADD COLUMN IF NOT EXISTS end_date TEXT DEFAULT '';

CREATE TABLE IF NOT EXISTS public.gdr_monthly_events (
  id TEXT PRIMARY KEY,
  month_label TEXT NOT NULL,
  d_day_tag TEXT DEFAULT '',
  target_segment TEXT DEFAULT '전체 단골',
  title TEXT NOT NULL,
  sms_template TEXT NOT NULL,
  tip TEXT DEFAULT '',
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.gdr_marketing_posts (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL DEFAULT 'technique', -- 'technique' | 'news'
  title TEXT NOT NULL,
  summary TEXT DEFAULT '',
  content TEXT NOT NULL,
  is_pinned BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.gdr_credit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID REFERENCES public.gdr_stores(id) ON DELETE CASCADE,
  store_name TEXT NOT NULL,
  delta INTEGER NOT NULL,
  balance_after INTEGER NOT NULL,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 가맹점별 호실 칸막이(store_id) 및 CRM v2 확장 컬럼
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS store_id TEXT NOT NULL DEFAULT 'default';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS tags JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS points INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS stamps INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avg_cycle_days INTEGER;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_contacted_at TIMESTAMPTZ;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS coupons JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS password_hash TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS store_id TEXT NOT NULL DEFAULT 'default';
ALTER TABLE public.crm_logs ADD COLUMN IF NOT EXISTS store_id TEXT NOT NULL DEFAULT 'default';
ALTER TABLE public.crm_logs ADD COLUMN IF NOT EXISTS channel TEXT DEFAULT 'sms';
ALTER TABLE public.crm_logs ADD COLUMN IF NOT EXISTS coupon_code TEXT;
ALTER TABLE public.crm_logs ADD COLUMN IF NOT EXISTS scheduled_at TIMESTAMPTZ;
ALTER TABLE public.crm_logs ADD COLUMN IF NOT EXISTS converted_count INTEGER;
ALTER TABLE public.crm_logs ADD COLUMN IF NOT EXISTS attributed_revenue BIGINT;
ALTER TABLE public.popups ADD COLUMN IF NOT EXISTS store_id TEXT NOT NULL DEFAULT 'default';
ALTER TABLE public.board_posts ADD COLUMN IF NOT EXISTS store_id TEXT NOT NULL DEFAULT 'default';
ALTER TABLE public.board_posts ADD COLUMN IF NOT EXISTS likes INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.board_posts ADD COLUMN IF NOT EXISTS comments JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.board_posts ADD COLUMN IF NOT EXISTS image_url TEXT DEFAULT '';
ALTER TABLE public.board_posts ADD COLUMN IF NOT EXISTS rating INTEGER DEFAULT 5;
ALTER TABLE public.board_posts ADD COLUMN IF NOT EXISTS product_name TEXT DEFAULT '';

-- 동일 전화번호라도 서로 다른 가맹점(a1 꽃집, a2 커피숍)에 각각 단골 등록 가능하도록 복합 유니크 지원
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_phone_key;
CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_store_phone ON public.profiles(store_id, phone);
CREATE INDEX IF NOT EXISTS idx_gdr_stores_key ON public.gdr_stores(store_key);
CREATE UNIQUE INDEX IF NOT EXISTS idx_gdr_stores_user_id ON public.gdr_stores(user_id) WHERE user_id IS NOT NULL;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.popups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.board_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_clicks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gdr_stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gdr_monthly_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gdr_marketing_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gdr_credit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
CREATE POLICY "Users can view own profile" ON public.profiles
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view own store" ON public.gdr_stores;
CREATE POLICY "Users can view own store" ON public.gdr_stores
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own store" ON public.gdr_stores;
CREATE POLICY "Users can insert own store" ON public.gdr_stores
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own store" ON public.gdr_stores;
CREATE POLICY "Users can update own store" ON public.gdr_stores
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Anyone can view published events" ON public.gdr_monthly_events;
CREATE POLICY "Anyone can view published events" ON public.gdr_monthly_events
  FOR SELECT USING (is_published = true);

DROP POLICY IF EXISTS "Anyone can view marketing posts" ON public.gdr_marketing_posts;
CREATE POLICY "Anyone can view marketing posts" ON public.gdr_marketing_posts
  FOR SELECT USING (true);

CREATE OR REPLACE FUNCTION public.auto_confirm_gdr_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NEW.email_confirmed_at IS NULL THEN
    NEW.email_confirmed_at := now();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_before_insert_confirm ON auth.users;
CREATE TRIGGER on_auth_user_before_insert_confirm
  BEFORE INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.auto_confirm_gdr_user();

CREATE OR REPLACE FUNCTION public.handle_new_gdr_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_account_type TEXT;
  v_owner_name TEXT;
  v_store_name TEXT;
  v_owner_phone TEXT;
  v_owner_email TEXT;
  v_birth_date TEXT;
  v_gender TEXT;
  v_marketing BOOLEAN;
  v_existing_id UUID;
  v_existing_profile_id UUID;
  v_store_code TEXT;
  v_store_key TEXT;
  v_next_num INTEGER;
  v_start_date TEXT;
  v_end_date TEXT;
  v_rand_hex TEXT;
BEGIN
  PERFORM pg_advisory_xact_lock(90210);

  v_account_type := lower(COALESCE(
    NULLIF(BTRIM(NEW.raw_user_meta_data->>'account_type'), ''),
    NULLIF(BTRIM(NEW.raw_user_meta_data->>'role'), ''),
    'owner'
  ));
  v_owner_email := lower(COALESCE(NEW.email, ''));
  v_owner_phone := COALESCE(BTRIM(NEW.raw_user_meta_data->>'phone_number'), '');
  v_birth_date := COALESCE(BTRIM(NEW.raw_user_meta_data->>'birth_date'), '');
  v_gender := COALESCE(BTRIM(NEW.raw_user_meta_data->>'gender'), '');
  v_marketing := COALESCE((NEW.raw_user_meta_data->>'marketing_consent')::boolean, true);

  -- [분양된 사용자 자체 Supabase · 최종소비자(단골 고객) 회원가입 분기]
  IF v_account_type = 'customer' THEN
    v_owner_name := COALESCE(NULLIF(BTRIM(NEW.raw_user_meta_data->>'name'), ''), '단골고객');

    -- 기존 비회원 주문 또는 수동 등록 단골과 전화번호/이메일 매칭 시 포인트·스탬프·쿠폰 그대로 연결
    IF v_owner_phone <> '' THEN
      SELECT id INTO v_existing_profile_id
      FROM public.profiles
      WHERE store_id = 'default'
        AND role <> 'owner'
        AND regexp_replace(phone, '\D', '', 'g') = regexp_replace(v_owner_phone, '\D', '', 'g')
      LIMIT 1;
    END IF;

    IF v_existing_profile_id IS NULL AND v_owner_email <> '' THEN
      SELECT id INTO v_existing_profile_id
      FROM public.profiles
      WHERE store_id = 'default'
        AND role <> 'owner'
        AND lower(COALESCE(email, '')) = v_owner_email
      LIMIT 1;
    END IF;

    IF v_existing_profile_id IS NOT NULL THEN
      UPDATE public.profiles
      SET
        user_id = COALESCE(user_id, NEW.id),
        name = CASE WHEN COALESCE(name, '') IN ('', '단골고객', '방문고객') THEN v_owner_name ELSE name END,
        email = COALESCE(NULLIF(email, ''), NULLIF(v_owner_email, '')),
        gender = CASE WHEN COALESCE(gender, '') = '' THEN v_gender ELSE gender END,
        birth_date = CASE WHEN COALESCE(birth_date, '') = '' THEN NULLIF(v_birth_date, '') ELSE birth_date END,
        marketing_consent = v_marketing
      WHERE id = v_existing_profile_id;
    ELSE
      INSERT INTO public.profiles (
        user_id, name, phone, email, gender, birth_date, marketing_consent,
        role, store_id, points, stamps, coupons, tags, memo
      )
      VALUES (
        NEW.id,
        v_owner_name,
        COALESCE(NULLIF(v_owner_phone, ''), 'cust_' || substr(NEW.id::text, 1, 8)),
        NULLIF(v_owner_email, ''),
        v_gender,
        NULLIF(v_birth_date, ''),
        v_marketing,
        'customer',
        'default',
        1000,
        1,
        '["WELCOME3000"]'::jsonb,
        '["#신규회원","#웰컴타깃"]'::jsonb,
        '자사몰 정식 회원가입 단골'
      )
      ON CONFLICT (user_id) DO UPDATE SET
        name = EXCLUDED.name,
        email = COALESCE(NULLIF(EXCLUDED.email, ''), public.profiles.email),
        gender = COALESCE(NULLIF(EXCLUDED.gender, ''), public.profiles.gender),
        birth_date = COALESCE(NULLIF(EXCLUDED.birth_date, ''), public.profiles.birth_date),
        marketing_consent = EXCLUDED.marketing_consent;
    END IF;

    RETURN NEW;
  END IF;

  -- [GDR 본진 · 스토어 운영자(사용자) 회원가입 분기]
  v_owner_name := COALESCE(NULLIF(BTRIM(NEW.raw_user_meta_data->>'name'), ''), '사용자');
  v_store_name := COALESCE(
    NULLIF(BTRIM(NEW.raw_user_meta_data->>'store_name'), ''),
    v_owner_name || '님의 스토어'
  );

  IF v_owner_email <> '' THEN
    SELECT id, store_code INTO v_existing_id, v_store_code
    FROM public.gdr_stores
    WHERE lower(owner_email) = v_owner_email
    LIMIT 1;
  END IF;

  IF v_existing_id IS NOT NULL THEN
    UPDATE public.gdr_stores
    SET
      user_id = COALESCE(user_id, NEW.id),
      owner_name = CASE WHEN COALESCE(owner_name, '') IN ('', '사용자', '사장님') THEN v_owner_name ELSE owner_name END,
      owner_phone = CASE WHEN COALESCE(owner_phone, '') = '' THEN v_owner_phone ELSE owner_phone END,
      birth_date = CASE WHEN COALESCE(birth_date, '') = '' THEN v_birth_date ELSE birth_date END,
      gender = CASE WHEN COALESCE(gender, '') = '' THEN v_gender ELSE gender END,
      marketing_consent = v_marketing
    WHERE id = v_existing_id;
  ELSE
    SELECT COALESCE(MAX((regexp_replace(store_code, '\D', '', 'g'))::integer), 0) + 1
    INTO v_next_num
    FROM public.gdr_stores
    WHERE store_code ~ '^a[0-9]+$';

    v_store_code := 'a' || COALESCE(v_next_num, 1)::text;
    v_rand_hex := substr(md5(random()::text || clock_timestamp()::text || NEW.id::text), 1, 12);
    v_store_key := 'gdr_live_' || v_store_code || '_' || v_rand_hex;
    v_start_date := to_char((now() AT TIME ZONE 'Asia/Seoul'), 'YYYY-MM-DD');
    v_end_date := to_char(((now() AT TIME ZONE 'Asia/Seoul') + interval '90 days'), 'YYYY-MM-DD');

    INSERT INTO public.gdr_stores (
      user_id,
      store_code,
      store_name,
      category,
      owner_name,
      owner_phone,
      owner_email,
      birth_date,
      gender,
      marketing_consent,
      store_key,
      cohort,
      start_date,
      end_date,
      plan,
      monthly_fee,
      customer_limit,
      sms_credits,
      daily_sms_limit,
      status
    ) VALUES (
      NEW.id,
      v_store_code,
      v_store_name,
      '',
      v_owner_name,
      v_owner_phone,
      v_owner_email,
      v_birth_date,
      v_gender,
      v_marketing,
      v_store_key,
      'CRM Pack v1.0',
      v_start_date,
      v_end_date,
      'standard',
      0,
      999999,
      0,
      500,
      'active'
    );
  END IF;

  INSERT INTO public.profiles (
    user_id, name, phone, email, gender, birth_date, marketing_consent, role, store_id
  )
  VALUES (
    NEW.id,
    v_owner_name,
    COALESCE(NULLIF(v_owner_phone, ''), 'gdr_' || substr(NEW.id::text, 1, 8)),
    v_owner_email,
    v_gender,
    v_birth_date,
    v_marketing,
    'owner',
    COALESCE(v_store_code, 'default')
  )
  ON CONFLICT (user_id) DO UPDATE SET
    name = EXCLUDED.name,
    email = COALESCE(NULLIF(EXCLUDED.email, ''), public.profiles.email),
    gender = COALESCE(NULLIF(EXCLUDED.gender, ''), public.profiles.gender),
    birth_date = COALESCE(NULLIF(EXCLUDED.birth_date, ''), public.profiles.birth_date),
    marketing_consent = EXCLUDED.marketing_consent;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING '[handle_new_gdr_user] error for user %: %', NEW.id, SQLERRM;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_gdr ON auth.users;
CREATE TRIGGER on_auth_user_created_gdr
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_gdr_user();

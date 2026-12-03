-- ============================================================================
-- TourKuy - Collaborative Trip & Staycation Planner
-- Supabase PostgreSQL Schema + Row Level Security + Realtime Configuration
-- ============================================================================

-- Enable UUID generation extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. TRIPS TABLE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.trips (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  share_code text NOT NULL UNIQUE,
  title text NOT NULL,
  destination text NOT NULL,
  maps_url text,
  start_date date NOT NULL,
  end_date date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT trips_share_code_length CHECK (char_length(share_code) = 6),
  CONSTRAINT trips_date_order CHECK (end_date >= start_date)
);

-- Safe migration if trips table already exists without maps_url
ALTER TABLE public.trips ADD COLUMN IF NOT EXISTS maps_url text;

CREATE INDEX IF NOT EXISTS idx_trips_share_code ON public.trips (share_code);

-- ----------------------------------------------------------------------------
-- 2. PARTICIPANTS TABLE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  name text NOT NULL,
  allocation_note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_participants_trip_id ON public.participants (trip_id);

-- ----------------------------------------------------------------------------
-- 3. ITINERARIES TABLE (RUNDOWN)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.itineraries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  day_number integer NOT NULL DEFAULT 1 CHECK (day_number >= 1),
  time text,
  title text NOT NULL,
  category text NOT NULL DEFAULT 'activity',
  status text NOT NULL DEFAULT 'confirmed',
  estimated_cost numeric(14, 2) CHECK (estimated_cost IS NULL OR estimated_cost >= 0),
  maps_url text,
  notes text,
  is_completed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Safe migrations if itineraries table already exists
ALTER TABLE public.itineraries ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'activity';
ALTER TABLE public.itineraries ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'confirmed';
ALTER TABLE public.itineraries ADD COLUMN IF NOT EXISTS estimated_cost numeric(14, 2);

CREATE INDEX IF NOT EXISTS idx_itineraries_trip_id_day ON public.itineraries (trip_id, day_number, time);

-- ----------------------------------------------------------------------------
-- 4. EXPENSES TABLE (PATUNGAN / SPLIT BILL)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  title text NOT NULL,
  amount numeric(14, 2) NOT NULL CHECK (amount > 0),
  paid_by uuid NOT NULL REFERENCES public.participants(id) ON DELETE CASCADE,
  split_among uuid[] NOT NULL DEFAULT '{}',
  receipt_url text,
  is_settlement boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT expenses_split_among_non_empty CHECK (cardinality(split_among) > 0)
);

-- Safe migrations if expenses table already exists
ALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS receipt_url text;
ALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS is_settlement boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_expenses_trip_id ON public.expenses (trip_id);

-- ----------------------------------------------------------------------------
-- 5. CHECKLISTS TABLE (PERLENGKAPAN BERSAMA)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.checklists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  item_name text NOT NULL,
  assigned_to uuid REFERENCES public.participants(id) ON DELETE SET NULL,
  is_checked boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_checklists_trip_id ON public.checklists (trip_id);

-- ----------------------------------------------------------------------------
-- ROW LEVEL SECURITY (Public Collaborative Access via Magic Link)
-- ----------------------------------------------------------------------------
-- TourKuy allows frictionless collaboration via unique 6-char share_code URLs
-- without mandatory login.
ALTER TABLE public.trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.itineraries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.checklists ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public access trips" ON public.trips;
CREATE POLICY "Public access trips" ON public.trips
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public access participants" ON public.participants;
CREATE POLICY "Public access participants" ON public.participants
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public access itineraries" ON public.itineraries;
CREATE POLICY "Public access itineraries" ON public.itineraries
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public access expenses" ON public.expenses;
CREATE POLICY "Public access expenses" ON public.expenses
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public access checklists" ON public.checklists;
CREATE POLICY "Public access checklists" ON public.checklists
  FOR ALL USING (true) WITH CHECK (true);

-- ----------------------------------------------------------------------------
-- REALTIME SUBSCRIPTIONS
-- ----------------------------------------------------------------------------
-- Replica Identity FULL ensures DELETE events include trip_id for filtered channels.
ALTER TABLE public.trips REPLICA IDENTITY FULL;
ALTER TABLE public.participants REPLICA IDENTITY FULL;
ALTER TABLE public.itineraries REPLICA IDENTITY FULL;
ALTER TABLE public.expenses REPLICA IDENTITY FULL;
ALTER TABLE public.checklists REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'trips'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.trips;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'participants'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.participants;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'itineraries'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.itineraries;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'expenses'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.expenses;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'checklists'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.checklists;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- SUPABASE STORAGE: RECEIPTS BUCKET (BUKTI TRANSAKSI & TRANSFER)
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'receipts',
  'receipts',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read receipts" ON storage.objects;
CREATE POLICY "Public read receipts" ON storage.objects
  FOR SELECT USING (bucket_id = 'receipts');

DROP POLICY IF EXISTS "Public upload receipts" ON storage.objects;
CREATE POLICY "Public upload receipts" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'receipts');

DROP POLICY IF EXISTS "Public delete receipts" ON storage.objects;
CREATE POLICY "Public delete receipts" ON storage.objects
  FOR DELETE USING (bucket_id = 'receipts');

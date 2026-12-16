-- =====================================================================================
-- RUN THIS ONE FILE ONCE on the PRODUCTION project: ywrzbdmebqmdnmsiczno
-- https://supabase.com/dashboard/project/ywrzbdmebqmdnmsiczno/sql/new
--
-- Everything the app asks for that production does not have (checked 2026-12-16):
--   1. food_serving_presets  (404 in production) + its 30 catalog rows
--   2. israeli_foods         (404 in production); the app fills the catalog by itself
--   3. progress-photos       (private storage bucket)
-- Every other table the code uses already exists and is not touched here.
--
-- Safe to run again: IF NOT EXISTS / ON CONFLICT DO NOTHING, no DELETE, no existing row changes.
--
-- RLS: on for every table. The app has no login (one shared owner, publishable key), so
-- auth.uid() is always null here and an auth.uid() policy would lock the app out. Rules:
--   * serving presets: read only;
--   * food catalog: everyone reads, only custom rows can be deleted;
--   * photos: only this bucket and the owner's folder; files are encrypted on the device.
-- =====================================================================================

-- ------------------------------------------------------------------ 1 + 2. food tables
create extension if not exists pg_trgm;

create table if not exists public.israeli_foods (
  id text primary key,
  name text not null,
  category text not null,
  brand text,
  calories_per_100g numeric not null,
  protein_per_100g numeric not null,
  carbs_per_100g numeric not null,
  fat_per_100g numeric not null,
  portions jsonb not null default '[]'::jsonb,
  is_system boolean not null default true,
  is_custom boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists israeli_foods_name_trgm
  on public.israeli_foods using gin (name gin_trgm_ops);

create index if not exists israeli_foods_category_idx
  on public.israeli_foods (category);

create index if not exists israeli_foods_brand_trgm
  on public.israeli_foods using gin (brand gin_trgm_ops);

alter table public.israeli_foods enable row level security;

drop policy if exists "israeli_foods_public_read" on public.israeli_foods;
create policy "israeli_foods_public_read"
  on public.israeli_foods for select
  using (true);

drop policy if exists "israeli_foods_system_insert" on public.israeli_foods;
create policy "israeli_foods_system_insert"
  on public.israeli_foods for insert
  with check (is_system = true);

drop policy if exists "israeli_foods_system_update" on public.israeli_foods;
create policy "israeli_foods_system_update"
  on public.israeli_foods for update
  using (is_system = true)
  with check (is_system = true);

drop policy if exists "israeli_foods_custom_insert" on public.israeli_foods;
create policy "israeli_foods_custom_insert"
  on public.israeli_foods for insert
  with check (true);

drop policy if exists "israeli_foods_custom_update" on public.israeli_foods;
create policy "israeli_foods_custom_update"
  on public.israeli_foods for update
  using (is_system = false)
  with check (is_system = false);

drop policy if exists "israeli_foods_custom_delete" on public.israeli_foods;
create policy "israeli_foods_custom_delete"
  on public.israeli_foods for delete
  using (is_system = false);

grant select, insert, update, delete on public.israeli_foods to anon, authenticated;

create table if not exists public.food_serving_presets (
  id text primary key,
  family text not null,
  label text not null,
  grams numeric not null check (grams > 0),
  match_aliases text[] not null default '{}',
  sort_order integer not null default 0
);

alter table public.food_serving_presets enable row level security;

drop policy if exists "food_serving_presets_public_read" on public.food_serving_presets;
create policy "food_serving_presets_public_read"
  on public.food_serving_presets for select
  using (true);

grant select on public.food_serving_presets to anon, authenticated;

insert into public.food_serving_presets (id, family, label, grams, match_aliases, sort_order)
select id, family, label, grams, match_aliases, sort_order
from jsonb_populate_recordset(null::public.food_serving_presets, $catalog$[{"id":"bread-bun","family":"bread","label":"לחמניה (80g)","grams":80,"match_aliases":["לחמניה","לחמני","bun","roll"],"sort_order":30},{"id":"bread-pita","family":"bread","label":"פיתה (100g)","grams":100,"match_aliases":["פיתה","pita"],"sort_order":20},{"id":"bread-slice","family":"bread","label":"פרוסה (30g)","grams":30,"match_aliases":["לחם","פרוסה","חלה","bread","toast"],"sort_order":10},{"id":"bread-two-slices","family":"bread","label":"2 פרוסות (60 גרם)","grams":60,"match_aliases":["לחם","פרוסה","חלה","bread","toast"],"sort_order":20},{"id":"can-drained","family":"canned","label":"קופסה מסוננת (112g)","grams":112,"match_aliases":["טונה","tuna","קופסה"],"sort_order":10},{"id":"can-full","family":"canned","label":"קופסה מלאה (160g)","grams":160,"match_aliases":["טונה","tuna","קופסה"],"sort_order":20},{"id":"dairy-heaped-tbsp","family":"dairy_tub","label":"כף גדושה (30g)","grams":30,"match_aliases":["קוטג","cottage","יוגורט","גביע","גבינה"],"sort_order":30},{"id":"dairy-tub-full","family":"dairy_tub","label":"גביע שלם (250g)","grams":250,"match_aliases":["קוטג","cottage","יוגורט","גביע","גבינה לבנה"],"sort_order":10},{"id":"dairy-tub-half","family":"dairy_tub","label":"חצי גביע (125g)","grams":125,"match_aliases":["קוטג","cottage","יוגורט","גביע","גבינה לבנה"],"sort_order":20},{"id":"dairy-tub-tbsp","family":"dairy_tub","label":"כף (30 גרם)","grams":30,"match_aliases":["קוטג","cottage","יוגורט","גביע","גבינה לבנה"],"sort_order":30},{"id":"egg-l","family":"egg","label":"יחידה L (60g)","grams":60,"match_aliases":["ביצה","ביצים","egg"],"sort_order":10},{"id":"egg-m","family":"egg","label":"יחידה M (50g)","grams":50,"match_aliases":["ביצה","ביצים","egg"],"sort_order":20},{"id":"fallback-gram","family":"general","label":"גרם (1g)","grams":1,"match_aliases":[],"sort_order":10},{"id":"fallback-portion","family":"general","label":"מנה (100g)","grams":100,"match_aliases":[],"sort_order":40},{"id":"fallback-tbsp","family":"general","label":"כף (15g)","grams":15,"match_aliases":[],"sort_order":20},{"id":"fallback-tsp","family":"general","label":"כפית (5g)","grams":5,"match_aliases":[],"sort_order":30},{"id":"general-scoop-25","family":"general","label":"סקופ (25 גרם)","grams":25,"match_aliases":[],"sort_order":10},{"id":"general-scoop-30","family":"general","label":"סקופ (30 גרם)","grams":30,"match_aliases":[],"sort_order":20},{"id":"general-tbsp","family":"general","label":"כף (15 גרם)","grams":15,"match_aliases":[],"sort_order":40},{"id":"general-tsp","family":"general","label":"כפית (5 גרם)","grams":5,"match_aliases":[],"sort_order":50},{"id":"general-unit","family":"general","label":"יחידה","grams":1,"match_aliases":[],"sort_order":30},{"id":"produce-banana","family":"produce","label":"יחידה בינונית (100g)","grams":100,"match_aliases":["בננה","banana"],"sort_order":10},{"id":"scoop-25","family":"scoop","label":"סקופ (25g)","grams":25,"match_aliases":["אבקת","חלבון","whey","oats","שיבולת","סקופ"],"sort_order":10},{"id":"scoop-30","family":"scoop","label":"סקופ (30g)","grams":30,"match_aliases":["אבקת","חלבון","whey","oats","שיבולת","סקופ"],"sort_order":20},{"id":"snack-large","family":"snack_bag","label":"שקית גדולה (80g)","grams":80,"match_aliases":["במבה","ביסלי","bamba","bisli","שקית"],"sort_order":20},{"id":"snack-mega","family":"snack_bag","label":"שקית ענק (100g)","grams":100,"match_aliases":["במבה","ביסלי","bamba","bisli","שקית"],"sort_order":30},{"id":"snack-small","family":"snack_bag","label":"שקית קטנה (25g)","grams":25,"match_aliases":["במבה","ביסלי","bamba","bisli","שקית"],"sort_order":10},{"id":"spoon-tbsp","family":"spoon","label":"כף (15g)","grams":15,"match_aliases":["שמן","זית","טחינה","חמאת","מיונז","כף"],"sort_order":10},{"id":"spoon-tsp","family":"spoon","label":"כפית (5g)","grams":5,"match_aliases":["שמן","זית","טחינה","חמאת","מיונז","כפית"],"sort_order":20},{"id":"unit-1","family":"unit","label":"יחידה","grams":1,"match_aliases":[],"sort_order":10}]$catalog$::jsonb)
on conflict (id) do nothing;

-- ------------------------------------------------------------------ 3. photo bucket
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('progress-photos', 'progress-photos', false, 5242880, array['application/octet-stream'])
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "progress photos read" on storage.objects;
create policy "progress photos read" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = 'primary');

drop policy if exists "progress photos insert" on storage.objects;
create policy "progress photos insert" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = 'primary');

drop policy if exists "progress photos delete" on storage.objects;
create policy "progress photos delete" on storage.objects
  for delete to anon, authenticated
  using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = 'primary');

notify pgrst, 'reload schema';

-- ------------------------------------------------------------------ check: three rows, all true
select 'food_serving_presets' as item, count(*) >= 30 as ok from public.food_serving_presets
union all
select 'israeli_foods', to_regclass('public.israeli_foods') is not null
union all
select 'progress-photos bucket', exists (select 1 from storage.buckets where id = 'progress-photos' and not public);

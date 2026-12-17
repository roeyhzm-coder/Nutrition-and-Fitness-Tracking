-- =====================================================================================
-- THE ONE FILE for production (project ywrzbdmebqmdnmsiczno): missing tables, photo bucket,
-- ownership by the signed-in user, and RLS by auth.uid() on every table.
--
-- Before running: create the account in the app's sign-in screen, so the user exists.
-- Run through:    node scripts/copy-production-sql.mjs   (fills in the owner's email, which
--                 is not stored here because this repository is public, and copies the result)
--
-- Safe to run again. Nothing is deleted and no existing value is changed: every row only
-- gets a new auth_user_id column. It is all one transaction, so an error changes nothing.
-- =====================================================================================
begin;

-- ------------------------------------------------------------------ 1. missing tables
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

create table if not exists public.food_serving_presets (
  id text primary key,
  family text not null,
  label text not null,
  grams numeric not null check (grams > 0),
  match_aliases text[] not null default '{}',
  sort_order integer not null default 0
);

insert into public.food_serving_presets (id, family, label, grams, match_aliases, sort_order)
select id, family, label, grams, match_aliases, sort_order
from jsonb_populate_recordset(null::public.food_serving_presets, $catalog$[{"id":"bread-bun","family":"bread","label":"לחמניה (80g)","grams":80,"match_aliases":["לחמניה","לחמני","bun","roll"],"sort_order":30},{"id":"bread-pita","family":"bread","label":"פיתה (100g)","grams":100,"match_aliases":["פיתה","pita"],"sort_order":20},{"id":"bread-slice","family":"bread","label":"פרוסה (30g)","grams":30,"match_aliases":["לחם","פרוסה","חלה","bread","toast"],"sort_order":10},{"id":"bread-two-slices","family":"bread","label":"2 פרוסות (60 גרם)","grams":60,"match_aliases":["לחם","פרוסה","חלה","bread","toast"],"sort_order":20},{"id":"can-drained","family":"canned","label":"קופסה מסוננת (112g)","grams":112,"match_aliases":["טונה","tuna","קופסה"],"sort_order":10},{"id":"can-full","family":"canned","label":"קופסה מלאה (160g)","grams":160,"match_aliases":["טונה","tuna","קופסה"],"sort_order":20},{"id":"dairy-heaped-tbsp","family":"dairy_tub","label":"כף גדושה (30g)","grams":30,"match_aliases":["קוטג","cottage","יוגורט","גביע","גבינה"],"sort_order":30},{"id":"dairy-tub-full","family":"dairy_tub","label":"גביע שלם (250g)","grams":250,"match_aliases":["קוטג","cottage","יוגורט","גביע","גבינה לבנה"],"sort_order":10},{"id":"dairy-tub-half","family":"dairy_tub","label":"חצי גביע (125g)","grams":125,"match_aliases":["קוטג","cottage","יוגורט","גביע","גבינה לבנה"],"sort_order":20},{"id":"dairy-tub-tbsp","family":"dairy_tub","label":"כף (30 גרם)","grams":30,"match_aliases":["קוטג","cottage","יוגורט","גביע","גבינה לבנה"],"sort_order":30},{"id":"egg-l","family":"egg","label":"יחידה L (60g)","grams":60,"match_aliases":["ביצה","ביצים","egg"],"sort_order":10},{"id":"egg-m","family":"egg","label":"יחידה M (50g)","grams":50,"match_aliases":["ביצה","ביצים","egg"],"sort_order":20},{"id":"fallback-gram","family":"general","label":"גרם (1g)","grams":1,"match_aliases":[],"sort_order":10},{"id":"fallback-portion","family":"general","label":"מנה (100g)","grams":100,"match_aliases":[],"sort_order":40},{"id":"fallback-tbsp","family":"general","label":"כף (15g)","grams":15,"match_aliases":[],"sort_order":20},{"id":"fallback-tsp","family":"general","label":"כפית (5g)","grams":5,"match_aliases":[],"sort_order":30},{"id":"general-scoop-25","family":"general","label":"סקופ (25 גרם)","grams":25,"match_aliases":[],"sort_order":10},{"id":"general-scoop-30","family":"general","label":"סקופ (30 גרם)","grams":30,"match_aliases":[],"sort_order":20},{"id":"general-tbsp","family":"general","label":"כף (15 גרם)","grams":15,"match_aliases":[],"sort_order":40},{"id":"general-tsp","family":"general","label":"כפית (5 גרם)","grams":5,"match_aliases":[],"sort_order":50},{"id":"general-unit","family":"general","label":"יחידה","grams":1,"match_aliases":[],"sort_order":30},{"id":"produce-banana","family":"produce","label":"יחידה בינונית (100g)","grams":100,"match_aliases":["בננה","banana"],"sort_order":10},{"id":"scoop-25","family":"scoop","label":"סקופ (25g)","grams":25,"match_aliases":["אבקת","חלבון","whey","oats","שיבולת","סקופ"],"sort_order":10},{"id":"scoop-30","family":"scoop","label":"סקופ (30g)","grams":30,"match_aliases":["אבקת","חלבון","whey","oats","שיבולת","סקופ"],"sort_order":20},{"id":"snack-large","family":"snack_bag","label":"שקית גדולה (80g)","grams":80,"match_aliases":["במבה","ביסלי","bamba","bisli","שקית"],"sort_order":20},{"id":"snack-mega","family":"snack_bag","label":"שקית ענק (100g)","grams":100,"match_aliases":["במבה","ביסלי","bamba","bisli","שקית"],"sort_order":30},{"id":"snack-small","family":"snack_bag","label":"שקית קטנה (25g)","grams":25,"match_aliases":["במבה","ביסלי","bamba","bisli","שקית"],"sort_order":10},{"id":"spoon-tbsp","family":"spoon","label":"כף (15g)","grams":15,"match_aliases":["שמן","זית","טחינה","חמאת","מיונז","כף"],"sort_order":10},{"id":"spoon-tsp","family":"spoon","label":"כפית (5g)","grams":5,"match_aliases":["שמן","זית","טחינה","חמאת","מיונז","כפית"],"sort_order":20},{"id":"unit-1","family":"unit","label":"יחידה","grams":1,"match_aliases":[],"sort_order":10}]$catalog$::jsonb)
on conflict (id) do nothing;

-- ------------------------------------------------------------------ 2. owner + RLS
do $$
declare
  v_email constant text := lower(trim('__OWNER_EMAIL__'));
  v_owner uuid;
  v_tables constant text[] := array['app_state', 'client_app_state', 'user_profile', 'workout_logs', 'exercise_defaults', 'body_measurements', 'user_saved_meals', 'fitness_tips', 'routines', 'phases_history', 'israeli_foods', 'food_serving_presets', 'recipes', 'grocery_lists', 'grocery_items'];
  t text;
  p record;
  v_before bigint;
  v_mine bigint;
begin
  select u.id into v_owner
  from auth.users u
  where lower(u.email) = v_email
    and u.email_confirmed_at is not null
  order by u.created_at
  limit 1;
  if v_owner is null then
    raise exception 'No confirmed account with the owner email yet. Create it in the app, open the link in the email, then run this again. Nothing was changed.';
  end if;

  foreach t in array v_tables loop
    if to_regclass('public.' || t) is null then
      raise notice 'skipped, does not exist: %', t;
      continue;
    end if;
    execute format('select count(*) from public.%I', t) into v_before;

    -- A column added with a constant default fills the existing rows without an UPDATE,
    -- so no trigger runs and every updated_at stays as it was.
    if not exists (
      select 1 from information_schema.columns c
      where c.table_schema = 'public' and c.table_name = t and c.column_name = 'auth_user_id'
    ) then
      execute format('alter table public.%I add column auth_user_id uuid not null default %L references auth.users (id)', t, v_owner);
    end if;
    -- The presets are only ever filled by this file, so they keep the owner as default.
    if t <> 'food_serving_presets' then
      execute format('alter table public.%I alter column auth_user_id set default auth.uid()', t);
    end if;
    execute format('create index if not exists %I on public.%I (auth_user_id)', t || '_auth_user_idx', t);

    execute format('alter table public.%I enable row level security', t);
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', p.policyname, t);
    end loop;
    execute format('create policy own_select on public.%I for select to authenticated using (auth_user_id = (select auth.uid()))', t);
    if t <> 'food_serving_presets' then
      execute format('create policy own_insert on public.%I for insert to authenticated with check (auth_user_id = (select auth.uid()))', t);
      execute format('create policy own_update on public.%I for update to authenticated using (auth_user_id = (select auth.uid())) with check (auth_user_id = (select auth.uid()))', t);
      execute format('create policy own_delete on public.%I for delete to authenticated using (auth_user_id = (select auth.uid()))', t);
    end if;

    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format(
      'grant %s on public.%I to authenticated',
      case when t = 'food_serving_presets' then 'select' else 'select, insert, update, delete' end, t
    );

    execute format('select count(*) from public.%I', t) into v_mine;
    if v_mine <> v_before then
      raise exception 'Row count of % changed (% to %). Nothing was saved.', t, v_before, v_mine;
    end if;
  end loop;
end $$;

-- ------------------------------------------------------------------ 3. photo bucket
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('progress-photos', 'progress-photos', false, 5242880, array['image/jpeg'])
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "progress photos read" on storage.objects;
create policy "progress photos read" on storage.objects for select to authenticated
  using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "progress photos insert" on storage.objects;
create policy "progress photos insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "progress photos delete" on storage.objects;
create policy "progress photos delete" on storage.objects for delete to authenticated
  using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Restrictive: no other policy in this project can ever open this bucket.
drop policy if exists "progress photos owner only" on storage.objects;
create policy "progress photos owner only" on storage.objects as restrictive for all to public
  using (bucket_id <> 'progress-photos' or (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id <> 'progress-photos' or (storage.foldername(name))[1] = (select auth.uid())::text);

notify pgrst, 'reload schema';

commit;

-- ------------------------------------------------------------------ check: every "ok" must be true
select
  t.name as item,
  coalesce((xpath('/row/n/text()', query_to_xml(format('select count(*) as n from public.%I', t.name), false, true, '')))[1]::text, '0') as rows,
  c.relrowsecurity
    and not has_table_privilege('anon', c.oid, 'select, insert, update, delete')
    and not exists (
      select 1 from pg_policies p
      where p.schemaname = 'public' and p.tablename = t.name
        and (p.roles <> '{authenticated}' or coalesce(p.qual, p.with_check) not like '%auth.uid()%')
    ) as ok
from unnest(array['app_state', 'client_app_state', 'user_profile', 'workout_logs', 'exercise_defaults', 'body_measurements', 'user_saved_meals', 'fitness_tips', 'routines', 'phases_history', 'israeli_foods', 'food_serving_presets', 'recipes', 'grocery_lists', 'grocery_items']) as t (name)
join pg_class c on c.oid = to_regclass('public.' || t.name)
union all
select 'progress-photos (bucket)', '-', exists (select 1 from storage.buckets b where b.id = 'progress-photos' and not b.public)
union all
select 'views over these tables: ' || coalesce(string_agg(distinct v.view_name, ', '), 'none'), '-', count(*) = 0
from information_schema.view_table_usage v
where v.table_schema = 'public' and v.view_schema = 'public'
  and v.table_name = any (array['app_state', 'client_app_state', 'user_profile', 'workout_logs', 'exercise_defaults', 'body_measurements', 'user_saved_meals', 'fitness_tips', 'routines', 'phases_history', 'israeli_foods', 'food_serving_presets', 'recipes', 'grocery_lists', 'grocery_items'])
  and has_table_privilege('anon', format('%I.%I', v.view_schema, v.view_name), 'select');

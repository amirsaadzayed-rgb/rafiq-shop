-- Run once in Supabase SQL Editor for the Rafiq app.
create table if not exists public.rafiq_shop_data (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null check (
    jsonb_typeof(payload) = 'object'
    and jsonb_typeof(payload->'products') = 'array'
    and jsonb_typeof(payload->'sales') = 'array'
    and jsonb_typeof(payload->'debts') = 'array'
    and jsonb_typeof(payload->'payments') = 'array'
  ),
  updated_at timestamptz not null default now()
);

alter table public.rafiq_shop_data enable row level security;
revoke all on table public.rafiq_shop_data from anon, authenticated;
grant select, insert, update on table public.rafiq_shop_data to authenticated;

drop policy if exists "Shop owners can read their own data" on public.rafiq_shop_data;
create policy "Shop owners can read their own data"
  on public.rafiq_shop_data for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Shop owners can create their own data" on public.rafiq_shop_data;
create policy "Shop owners can create their own data"
  on public.rafiq_shop_data for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Shop owners can update their own data" on public.rafiq_shop_data;
create policy "Shop owners can update their own data"
  on public.rafiq_shop_data for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

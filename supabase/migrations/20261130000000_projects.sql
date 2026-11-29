-- Create's designs in the account, so they open on any device and outgrow the
-- browser's few megabytes. This table is each design's card (name, size,
-- page count, a small thumbnail); the design itself (every page as JSON,
-- pictures inside) lives in the private R2 bucket at
-- projects/<user id>/<project id>.json, signed by r2-sign for its owner only.
-- A database row stays small, so the free database doesn't fill with designs.

create table public.projects (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- the id Create makes (time + random, base 36), the same as in the browser
  id text not null check (id ~ '^[a-z0-9]{6,24}$'),
  name text not null default 'Untitled design' check (char_length(name) <= 200),
  w integer check (w between 1 and 20000),
  h integer check (h between 1 and 20000),
  pages integer not null default 1 check (pages between 1 and 500),
  -- a small JPEG data URL (280 px), for the Projects panel
  thumb text check (thumb is null or char_length(thumb) <= 200000),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index projects_user_updated on public.projects (user_id, updated_at desc);

alter table public.projects enable row level security;

-- each account sees and changes only its own designs
create policy projects_select on public.projects for select using (user_id = auth.uid());
create policy projects_insert on public.projects for insert with check (user_id = auth.uid());
create policy projects_update on public.projects for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy projects_delete on public.projects for delete using (user_id = auth.uid());

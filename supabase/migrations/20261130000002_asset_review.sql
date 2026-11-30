-- Admin Review mode (curation): each asset's decision, made one by one with
-- the keyboard. keep: stays as it is; element: a simple single object that
-- should become a Create element (moved once its SVG is exported). Hiding
-- uses status = 'hidden' as before; nothing is deleted. null: not reviewed.
alter table public.assets add column if not exists review text
  check (review is null or review in ('keep', 'element'));

-- the review queue reads the assets still to decide, per type
create index if not exists assets_review_queue_idx
  on public.assets (type, created_at)
  where review is null and status = 'published';

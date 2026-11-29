-- A mockup that has a kit (public-files/mockups/<code>/kit/) can be filled in
-- Create. The mark lives on the asset, so a new kit shows in Create as soon
-- as it's published, without a code change.
alter table public.assets add column if not exists has_kit boolean not null default false;

create index if not exists assets_has_kit_idx
  on public.assets (published_at desc)
  where has_kit;

-- the first nine kits (MK AI 1126), made with scripts/mockup-kit
update public.assets set has_kit = true
where type = 'mockup' and code in (
  'KD-MK-4643058',
  'KD-MK-6499775',
  'KD-MK-4734808',
  'KD-MK-1619140',
  'KD-MK-4108566',
  'KD-MK-3034186',
  'KD-MK-5357232',
  'KD-MK-4830050',
  'KD-MK-7961826'
);

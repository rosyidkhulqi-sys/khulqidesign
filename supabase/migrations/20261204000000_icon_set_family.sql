-- One icon set drawn in several styles (Autumn in Outline and in Glyph):
-- sets with the same family are linked, so each set's page offers the
-- others ("Also in Glyph"). Empty: the set stands alone.
alter table public.asset_sets
  add column if not exists family text;

create index if not exists asset_sets_family_idx
  on public.asset_sets (family) where family is not null;

-- the pairs already published
update public.asset_sets set family = 'Autumn'
  where type = 'icon' and family is null and name in ('Autumn Glyph Icon Set', 'Autumn Outline Icon Set');
update public.asset_sets set family = 'UI'
  where type = 'icon' and family is null and name in ('UI Glyph Icon Set', 'UI Outline Icon Set');

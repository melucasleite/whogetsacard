-- A note about a person: what goes in their envelope, who to mention. It is
-- for whoever keeps the address book and never prints on the envelope.
alter table public.people
  add column notes text not null default '' check (char_length(notes) <= 500);

-- `create or replace view` only takes a new column at the end of the list.
create or replace view public.people_list
with (security_invoker = true) as
select
  p.id,
  p.user_id,
  p.name,
  p.country,
  p.line1,
  p.line2,
  p.neighborhood,
  p.city,
  p.region,
  p.postal_code,
  p.search,
  p.name_key,
  p.created_at,
  p.updated_at,
  coalesce(
    (select array_agg(pg.group_id) from public.person_groups pg where pg.person_id = p.id),
    '{}'::uuid[]
  ) as group_ids,
  exists (
    select 1 from public.sent_cards s
    where s.person_id = p.id and s.season = public.current_season()
  ) as sent,
  coalesce(
    (select array_agg(s.season order by s.season) from public.sent_cards s where s.person_id = p.id),
    '{}'::int[]
  ) as sent_seasons,
  p.notes
from public.people p;

-- Cards per year. The address book could only see this year's cards; now it
-- can look at, and mark, any year. Everything here still answers the old way
-- when no year is given.

alter table public.sent_cards
  add constraint sent_cards_season_range check (season between 2000 and 2100);

-- `sent_seasons` lists the years each person was sent a card, so a list can
-- be filtered by any of them. `sent` stays as "sent this year".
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
  ) as sent_seasons
from public.people p;

-- The numbers on the home screen for one year, plus the options for the
-- filters and the years that have cards.
drop function public.address_book_summary();

create function public.address_book_summary(for_season int default null)
returns json
language sql
stable
security invoker
set search_path = ''
as $$
  select json_build_object(
    'current', public.current_season(),
    'season', coalesce(for_season, public.current_season()),
    'seasons', coalesce((
      select to_json(array_agg(distinct s.season order by s.season desc))
      from public.sent_cards s
    ), '[]'::json),
    'people', (select count(*) from public.people),
    'sent', (
      select count(*) from public.sent_cards s
      where s.season = coalesce(for_season, public.current_season())
    ),
    'countries', coalesce((
      select json_agg(json_build_object('country', c.country, 'count', c.n)
                      order by c.n desc, c.country)
      from (select country, count(*) as n from public.people group by country) c
    ), '[]'::json),
    'groups', coalesce((
      select json_agg(json_build_object(
        'id', g.id,
        'name', g.name,
        'count', (select count(*) from public.person_groups pg where pg.group_id = g.id)
      ) order by lower(g.name))
      from public.groups g
    ), '[]'::json)
  )
$$;

drop function public.mark_sent(uuid[], boolean);

create function public.mark_sent(ids uuid[], sent boolean, for_season int default null)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  target int := coalesce(for_season, public.current_season());
begin
  if sent then
    insert into public.sent_cards (person_id, season)
    select p.id, target from public.people p where p.id = any (ids)
    on conflict do nothing;
  else
    delete from public.sent_cards s
    where s.person_id = any (ids) and s.season = target;
  end if;
end;
$$;

revoke execute on function
  public.address_book_summary(int),
  public.mark_sent(uuid[], boolean, int)
from public, anon;
grant execute on function
  public.address_book_summary(int),
  public.mark_sent(uuid[], boolean, int)
to authenticated;

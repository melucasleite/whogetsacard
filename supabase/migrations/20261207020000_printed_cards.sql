-- A card goes out in three steps: the envelope is printed, the card is signed,
-- then it is sent. `sent_cards` holds the last step; this holds the first, the
-- same way: one row per person and year. The two are ticked separately.

create table public.printed_cards (
  person_id uuid not null,
  season int not null default public.current_season(),
  user_id uuid not null default auth.uid(),
  printed_at timestamptz not null default now(),
  primary key (person_id, season),
  foreign key (person_id, user_id) references public.people (id, user_id) on delete cascade,
  constraint printed_cards_season_range check (season between 2000 and 2100)
);

create index printed_cards_user_season_idx on public.printed_cards (user_id, season);

alter table public.printed_cards enable row level security;

create policy "project rows" on public.printed_cards for all to authenticated
  using (public.can_access_project(user_id))
  with check (public.can_access_project(user_id));

create trigger keep_project before update of user_id on public.printed_cards
  for each row execute function mintedcards_private.keep_project();

revoke all on public.printed_cards from anon;
grant select, insert, update, delete on public.printed_cards to authenticated;

-- Until now the print screen offered to mark what it printed as sent, so a
-- card that is marked as sent has had its envelope printed.
insert into public.printed_cards (person_id, season, user_id, printed_at)
select s.person_id, s.season, s.user_id, s.sent_at from public.sent_cards s;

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
  p.notes,
  coalesce(
    (select array_agg(r.season order by r.season) from public.printed_cards r where r.person_id = p.id),
    '{}'::int[]
  ) as printed_seasons
from public.people p;

-- The home screen numbers, now with how many envelopes are printed. A year
-- with only printed envelopes is a year with cards in it too.
create or replace function public.project_summary(project uuid, for_season int default null)
returns json
language sql stable security invoker set search_path = ''
as $$
  select json_build_object(
    'current', public.current_season(),
    'season', coalesce(for_season, public.current_season()),
    'seasons', coalesce((
      select to_json(array_agg(c.season order by c.season desc))
      from (
        select s.season from public.sent_cards s where s.user_id = project
        union
        select r.season from public.printed_cards r where r.user_id = project
      ) c
    ), '[]'::json),
    'people', (select count(*) from public.people p where p.user_id = project),
    'printed', (
      select count(*) from public.printed_cards r
      where r.user_id = project and r.season = coalesce(for_season, public.current_season())
    ),
    'sent', (
      select count(*) from public.sent_cards s
      where s.user_id = project and s.season = coalesce(for_season, public.current_season())
    ),
    'countries', coalesce((
      select json_agg(json_build_object('country', c.country, 'count', c.n)
                      order by c.n desc, c.country)
      from (select country, count(*) as n from public.people where user_id = project group by country) c
    ), '[]'::json),
    'groups', coalesce((
      select json_agg(json_build_object(
        'id', g.id,
        'name', g.name,
        'count', (select count(*) from public.person_groups pg where pg.group_id = g.id)
      ) order by lower(g.name))
      from public.groups g where g.user_id = project
    ), '[]'::json)
  )
$$;

create function public.project_mark_printed(project uuid, ids uuid[], printed boolean, for_season int default null)
returns void
language plpgsql security invoker set search_path = ''
as $$
declare
  target int := coalesce(for_season, public.current_season());
begin
  if printed then
    insert into public.printed_cards (person_id, user_id, season)
    select p.id, p.user_id, target from public.people p where p.user_id = project and p.id = any (ids)
    on conflict do nothing;
  else
    delete from public.printed_cards r
    where r.user_id = project and r.person_id = any (ids) and r.season = target;
  end if;
end;
$$;

revoke all on function public.project_mark_printed(uuid, uuid[], boolean, int) from public, anon;
grant execute on function public.project_mark_printed(uuid, uuid[], boolean, int) to authenticated;

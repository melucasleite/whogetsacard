-- Mintedcards: an address book for holiday cards.
-- Every row belongs to one user. Row-level security keeps it that way, and
-- composite foreign keys stop one account from pointing at another's rows.

create extension if not exists unaccent with schema extensions;

-- Lowercase with accents removed, so a search for "joao" finds "João".
create or replace function public.fold(value text)
returns text
language sql
immutable
parallel safe
strict
set search_path = ''
as $$
  select lower(extensions.unaccent('extensions.unaccent'::regdictionary, value))
$$;

-- Cards are counted per holiday season, which is the calendar year.
create or replace function public.current_season()
returns int
language sql
stable
set search_path = ''
as $$
  select extract(year from now())::int
$$;

create table public.people (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The name as it goes on the envelope: "The Cohen Family", "Ana e João Souza".
  name text not null check (char_length(btrim(name)) between 1 and 200),
  -- ISO 3166-1 alpha-2.
  country text not null default 'US' check (country ~ '^[A-Z]{2}$'),
  line1 text not null default '' check (char_length(line1) <= 200),
  line2 text not null default '' check (char_length(line2) <= 200),
  -- Bairro, colonia, suburb: the part of town below the city.
  neighborhood text not null default '' check (char_length(neighborhood) <= 120),
  city text not null default '' check (char_length(city) <= 120),
  -- State, province or prefecture. A region key when the country has a list.
  region text not null default '' check (char_length(region) <= 120),
  postal_code text not null default '' check (char_length(postal_code) <= 20),
  search text generated always as (
    public.fold(
      name || ' ' || line1 || ' ' || line2 || ' ' || neighborhood || ' ' ||
      city || ' ' || region || ' ' || postal_code
    )
  ) stored,
  name_key text generated always as (public.fold(name)) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create index people_user_name_idx on public.people (user_id, name_key);
create index people_user_country_idx on public.people (user_id, country);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

create unique index groups_user_name_idx on public.groups (user_id, lower(name));

create table public.person_groups (
  person_id uuid not null,
  group_id uuid not null,
  user_id uuid not null default auth.uid(),
  primary key (person_id, group_id),
  foreign key (person_id, user_id) references public.people (id, user_id) on delete cascade,
  foreign key (group_id, user_id) references public.groups (id, user_id) on delete cascade
);

create index person_groups_group_idx on public.person_groups (group_id);

create table public.sent_cards (
  person_id uuid not null,
  season int not null default public.current_season(),
  user_id uuid not null default auth.uid(),
  sent_at timestamptz not null default now(),
  primary key (person_id, season),
  foreign key (person_id, user_id) references public.people (id, user_id) on delete cascade
);

create index sent_cards_user_season_idx on public.sent_cards (user_id, season);

create table public.settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  -- Where the cards are mailed from. Decides when the country line is printed.
  from_country text not null default 'US' check (from_country ~ '^[A-Z]{2}$'),
  return_address text not null default '' check (char_length(return_address) <= 400),
  envelope_style text not null default 'classic'
    check (envelope_style in ('classic', 'script', 'modern')),
  updated_at timestamptz not null default now()
);

-- Housekeeping -------------------------------------------------------------

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger people_touch before update on public.people
  for each row execute function public.touch_updated_at();
create trigger settings_touch before update on public.settings
  for each row execute function public.touch_updated_at();

-- The app is free and open to anyone, so cap what one account can store.
create or replace function public.enforce_people_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.people where user_id = new.user_id) >= 5000 then
    raise exception 'An address book holds up to 5,000 people.'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger people_limit before insert on public.people
  for each row execute function public.enforce_people_limit();

-- Row-level security -------------------------------------------------------

alter table public.people enable row level security;
alter table public.groups enable row level security;
alter table public.person_groups enable row level security;
alter table public.sent_cards enable row level security;
alter table public.settings enable row level security;

create policy "own rows" on public.people for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own rows" on public.groups for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own rows" on public.person_groups for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own rows" on public.sent_cards for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own rows" on public.settings for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.people, public.groups, public.person_groups,
  public.sent_cards, public.settings from anon;
grant select, insert, update, delete on public.people, public.groups,
  public.person_groups, public.sent_cards, public.settings to authenticated;

-- Reading ------------------------------------------------------------------

-- One row per person with their groups and whether this season's card went
-- out. security_invoker makes the view obey the caller's row-level security.
create view public.people_list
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
  ) as sent
from public.people p;

revoke all on public.people_list from anon;
grant select on public.people_list to authenticated;

-- The numbers on the home screen plus the options for the filters.
create or replace function public.address_book_summary()
returns json
language sql
stable
security invoker
set search_path = ''
as $$
  select json_build_object(
    'season', public.current_season(),
    'people', (select count(*) from public.people),
    'sent', (
      select count(*) from public.sent_cards
      where season = public.current_season()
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

-- Bulk actions take arrays in the request body: a few hundred ids do not fit
-- in a URL filter.

create or replace function public.people_by_ids(ids uuid[])
returns setof public.people_list
language sql
stable
security invoker
set search_path = ''
as $$
  select * from public.people_list where id = any (ids) order by name_key, id
$$;

create or replace function public.mark_sent(ids uuid[], sent boolean)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if sent then
    insert into public.sent_cards (person_id)
    select p.id from public.people p where p.id = any (ids)
    on conflict do nothing;
  else
    delete from public.sent_cards s
    where s.person_id = any (ids) and s.season = public.current_season();
  end if;
end;
$$;

create or replace function public.delete_people(ids uuid[])
returns void
language sql
security invoker
set search_path = ''
as $$
  delete from public.people where id = any (ids)
$$;

create or replace function public.add_to_group(ids uuid[], target uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.person_groups (person_id, group_id)
  select p.id, target from public.people p where p.id = any (ids)
  on conflict do nothing
$$;

revoke execute on function
  public.address_book_summary(),
  public.people_by_ids(uuid[]),
  public.mark_sent(uuid[], boolean),
  public.delete_people(uuid[]),
  public.add_to_group(uuid[], uuid)
from public, anon;
grant execute on function
  public.fold(text),
  public.address_book_summary(),
  public.people_by_ids(uuid[]),
  public.mark_sent(uuid[], boolean),
  public.delete_people(uuid[]),
  public.add_to_group(uuid[], uuid)
to authenticated;

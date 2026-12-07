-- Each existing account owns one project. Its UUID is already the ownership
-- key on address book rows, so adding a team needs no data migration.
create schema if not exists mintedcards_private;
revoke all on schema mintedcards_private from public, anon, authenticated;

create table mintedcards_private.project_members (
  project_id uuid not null references auth.users(id) on delete cascade,
  member_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (project_id, member_id),
  check (project_id <> member_id)
);
create index project_members_member_idx
  on mintedcards_private.project_members (member_id, project_id);

create table mintedcards_private.project_invites (
  id uuid primary key default gen_random_uuid(),
  token text not null unique default (replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')),
  project_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('address', 'team')),
  label text not null check (char_length(btrim(label)) between 1 and 200),
  country text check (country ~ '^[A-Z]{2}$'),
  locale text check (locale ~ '^[a-z]{2}(-[A-Za-z]{2,4})?$'),
  required_fields text[] not null default '{}' check (
    required_fields <@ array['neighborhood', 'city', 'region', 'postal_code']
  ),
  recipient_id uuid,
  updates_recipient boolean not null default false,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days'),
  accepted_at timestamptz,
  completed_at timestamptz,
  revoked_at timestamptz,
  accepted_by uuid references auth.users(id) on delete set null,
  foreign key (recipient_id, project_id)
    references public.people (id, user_id) on delete set null (recipient_id),
  check ((kind = 'address') = (country is not null and locale is not null)),
  check (completed_at is null or accepted_at is not null)
);
create index project_invites_project_idx
  on mintedcards_private.project_invites (project_id, created_at desc, id);

-- This helper uses the authenticated caller from the request, never a user ID
-- chosen by the client. Membership data itself is outside the API schema.
create function public.can_access_project(project uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select (select auth.uid()) = project or exists (
    select 1 from mintedcards_private.project_members m
    where m.project_id = project and m.member_id = (select auth.uid())
  )
$$;
revoke all on function public.can_access_project(uuid) from public, anon;
grant execute on function public.can_access_project(uuid) to authenticated;

create function mintedcards_private.keep_project()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.user_id is distinct from old.user_id then
    raise exception 'An address book row cannot move to another project.';
  end if;
  return new;
end
$$;

do $$
declare table_name text;
begin
  foreach table_name in array array['people', 'groups', 'person_groups', 'sent_cards', 'settings']
  loop
    execute format('drop policy "own rows" on public.%I', table_name);
    execute format(
      'create policy "project rows" on public.%I for all to authenticated
       using (public.can_access_project(user_id))
       with check (public.can_access_project(user_id))', table_name
    );
    execute format(
      'create trigger keep_project before update of user_id on public.%I
       for each row execute function mintedcards_private.keep_project()', table_name
    );
  end loop;
end
$$;

create or replace function public.enforce_people_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Serialize inserts per project so concurrent invite submissions respect the cap.
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
  if (select count(*) from public.people where user_id = new.user_id) >= 5000 then
    raise exception 'An address book holds up to 5,000 people.'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create function public.project_summary(project uuid, for_season int default null)
returns json
language sql stable security invoker set search_path = ''
as $$
  select json_build_object(
    'current', public.current_season(),
    'season', coalesce(for_season, public.current_season()),
    'seasons', coalesce((
      select to_json(array_agg(distinct s.season order by s.season desc))
      from public.sent_cards s where s.user_id = project
    ), '[]'::json),
    'people', (select count(*) from public.people p where p.user_id = project),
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

create function public.project_people_by_ids(project uuid, ids uuid[])
returns setof public.people_list
language sql stable security invoker set search_path = ''
as $$
  select * from public.people_list where user_id = project and id = any (ids) order by name_key, id
$$;

create function public.project_mark_sent(project uuid, ids uuid[], sent boolean, for_season int default null)
returns void
language plpgsql security invoker set search_path = ''
as $$
declare
  target int := coalesce(for_season, public.current_season());
begin
  if sent then
    insert into public.sent_cards (person_id, user_id, season)
    select p.id, p.user_id, target from public.people p where p.user_id = project and p.id = any (ids)
    on conflict do nothing;
  else
    delete from public.sent_cards s
    where s.user_id = project and s.person_id = any (ids) and s.season = target;
  end if;
end;
$$;

create function public.project_delete_people(project uuid, ids uuid[])
returns void
language sql security invoker set search_path = ''
as $$
  delete from public.people where user_id = project and id = any (ids)
$$;

create function public.project_add_to_group(project uuid, ids uuid[], target uuid)
returns void
language sql security invoker set search_path = ''
as $$
  insert into public.person_groups (person_id, group_id, user_id)
  select p.id, g.id, p.user_id
  from public.people p join public.groups g on g.id = target and g.user_id = p.user_id
  where p.user_id = project and p.id = any (ids)
  on conflict do nothing
$$;

-- The previous app release and existing API clients stay scoped to their own book.
create or replace function public.address_book_summary(for_season int default null)
returns json language sql stable security invoker set search_path = ''
as $$ select public.project_summary(auth.uid(), for_season) $$;
create or replace function public.people_by_ids(ids uuid[])
returns setof public.people_list language sql stable security invoker set search_path = ''
as $$ select * from public.project_people_by_ids(auth.uid(), ids) $$;
create or replace function public.mark_sent(ids uuid[], sent boolean, for_season int default null)
returns void language sql security invoker set search_path = ''
as $$ select public.project_mark_sent(auth.uid(), ids, sent, for_season) $$;
create or replace function public.delete_people(ids uuid[])
returns void language sql security invoker set search_path = ''
as $$ select public.project_delete_people(auth.uid(), ids) $$;
create or replace function public.add_to_group(ids uuid[], target uuid)
returns void language sql security invoker set search_path = ''
as $$ select public.project_add_to_group(auth.uid(), ids, target) $$;

create function public.shared_projects()
returns table (id uuid, owner_email text)
language sql stable security definer set search_path = ''
as $$
  select m.project_id, u.email::text
  from mintedcards_private.project_members m
  join auth.users u on u.id = m.project_id
  where m.member_id = (select auth.uid())
  order by u.email, m.project_id
$$;

create function public.project_users()
returns table (id uuid, email text, joined_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select m.member_id, u.email::text, m.joined_at
  from mintedcards_private.project_members m
  join auth.users u on u.id = m.member_id
  where m.project_id = (select auth.uid())
  order by m.joined_at desc, m.member_id
$$;

create function mintedcards_private.invite_status(
  i mintedcards_private.project_invites
)
returns text
language sql stable set search_path = ''
as $$
  select case
    when i.completed_at is not null then 'completed'
    when i.revoked_at is not null or (i.updates_recipient and i.recipient_id is null) then 'revoked'
    when i.expires_at <= now() then 'expired'
    else 'pending'
  end
$$;

create function public.project_invites(page_offset integer default 0, invite_kind text default null)
returns table (
  id uuid, kind text, label text, country text, locale text, status text,
  created_at timestamptz, expires_at timestamptz, accepted_at timestamptz,
  completed_at timestamptz, member_email text
)
language sql stable security definer set search_path = ''
as $$
  select i.id, i.kind, i.label, i.country, i.locale, mintedcards_private.invite_status(i),
         i.created_at, i.expires_at, i.accepted_at, i.completed_at, u.email::text
  from mintedcards_private.project_invites i
  left join auth.users u on u.id = i.accepted_by
  where i.project_id = (select auth.uid()) and (invite_kind is null or i.kind = invite_kind)
  order by i.created_at desc, i.id
  limit 26 offset greatest(0, page_offset)
$$;

create function public.create_project_invite(
  invite_kind text, invite_label text, invite_country text default null,
  invite_locale text default null, invite_required_fields text[] default '{}',
  invite_recipient uuid default null
)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  new_token text;
  recipient_name text;
begin
  if owner_id is null then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text, 1));
  if (select count(*) from mintedcards_private.project_invites
      where project_id = owner_id and created_at > now() - interval '1 day') >= 100 then
    raise exception 'You can create up to 100 invitation links per day.' using errcode = '23514';
  end if;
  if invite_recipient is not null then
    if invite_kind <> 'address' then raise check_violation; end if;
    select p.name into recipient_name from public.people p
    where p.id = invite_recipient and p.user_id = owner_id;
    if not found then raise no_data_found; end if;
  end if;
  insert into mintedcards_private.project_invites (
    project_id, kind, label, country, locale, required_fields, recipient_id, updates_recipient
  ) values (
    owner_id, invite_kind, coalesce(recipient_name, btrim(invite_label)),
    invite_country, invite_locale, invite_required_fields, invite_recipient, invite_recipient is not null
  ) returning token into new_token;
  return new_token;
end
$$;

create function public.copy_project_invite(invite_id uuid)
returns text
language sql stable security definer set search_path = ''
as $$
  select i.token from mintedcards_private.project_invites i
  where i.id = invite_id and i.project_id = (select auth.uid())
    and mintedcards_private.invite_status(i) = 'pending'
$$;

create function public.revoke_project_invite(invite_id uuid)
returns boolean
language sql security definer set search_path = ''
as $$
  with revoked as (
    update mintedcards_private.project_invites i set revoked_at = now()
    where i.id = invite_id and i.project_id = (select auth.uid())
      and mintedcards_private.invite_status(i) = 'pending'
    returning 1
  )
  select exists (select 1 from revoked)
$$;

create function public.get_project_invite(invite_token text, invite_kind text)
returns table (country text, locale text, status text, accepted boolean, joined_project uuid)
language sql stable security definer set search_path = ''
as $$
  select i.country, i.locale, mintedcards_private.invite_status(i), i.accepted_at is not null,
         case when i.accepted_by = (select auth.uid()) and exists (
           select 1 from mintedcards_private.project_members m
           where m.project_id = i.project_id and m.member_id = i.accepted_by
         ) then i.project_id end
  from mintedcards_private.project_invites i
  where i.token = invite_token and i.kind = invite_kind
$$;

create function public.start_address_invite(invite_token text)
returns boolean
language sql security definer set search_path = ''
as $$
  with accepted as (
    update mintedcards_private.project_invites i set accepted_at = coalesce(i.accepted_at, now())
    where i.token = invite_token and i.kind = 'address'
      and mintedcards_private.invite_status(i) = 'pending'
    returning 1
  )
  select exists (select 1 from accepted)
$$;

create function public.complete_address_invite(invite_token text, address jsonb)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  i mintedcards_private.project_invites;
  recipient public.people;
begin
  -- An existing contact may be deleted concurrently. Lock the person before
  -- the invite in the same order as the foreign-key action.
  select * into i from mintedcards_private.project_invites
  where token = invite_token and kind = 'address';
  if not found then return false; end if;
  if i.updates_recipient then
    perform 1 from public.people where id = i.recipient_id and user_id = i.project_id for update;
    if not found then return false; end if;
  end if;

  select * into i from mintedcards_private.project_invites
  where token = invite_token and kind = 'address' for update;
  if not found or mintedcards_private.invite_status(i) <> 'pending'
     or i.accepted_at is null then return false; end if;

  if nullif(btrim(address ->> 'name'), '') is null or
     nullif(btrim(address ->> 'line1'), '') is null or
     exists (select from unnest(i.required_fields) as field
             where nullif(btrim(address ->> field), '') is null) then
    raise check_violation;
  end if;
  recipient := jsonb_populate_record(null::public.people, address);
  if i.updates_recipient then
    update public.people p set
      name = btrim(recipient.name), country = i.country, line1 = btrim(recipient.line1),
      line2 = coalesce(btrim(recipient.line2), ''), neighborhood = coalesce(btrim(recipient.neighborhood), ''),
      city = coalesce(btrim(recipient.city), ''), region = coalesce(btrim(recipient.region), ''),
      postal_code = coalesce(btrim(recipient.postal_code), '')
    where p.id = i.recipient_id and p.user_id = i.project_id;
  else
    insert into public.people (user_id, name, country, line1, line2, neighborhood, city, region, postal_code)
    values (i.project_id, btrim(recipient.name), i.country, btrim(recipient.line1),
            coalesce(btrim(recipient.line2), ''), coalesce(btrim(recipient.neighborhood), ''),
            coalesce(btrim(recipient.city), ''), coalesce(btrim(recipient.region), ''),
            coalesce(btrim(recipient.postal_code), ''))
    returning id into i.recipient_id;
  end if;
  update mintedcards_private.project_invites set completed_at = now(), recipient_id = i.recipient_id
  where id = i.id;
  return true;
end
$$;

create function public.accept_team_invite(invite_token text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  i mintedcards_private.project_invites;
  member uuid := auth.uid();
begin
  if member is null then raise insufficient_privilege; end if;
  select * into i from mintedcards_private.project_invites
  where token = invite_token and kind = 'team' for update;
  if not found then return null; end if;
  if i.accepted_by = member and exists (
    select 1 from mintedcards_private.project_members m
    where m.project_id = i.project_id and m.member_id = member
  ) then return i.project_id; end if;
  if i.project_id = member or mintedcards_private.invite_status(i) <> 'pending' then return null; end if;

  insert into mintedcards_private.project_members (project_id, member_id)
  values (i.project_id, member)
  on conflict do nothing;
  -- An existing member can open their project without consuming a fresh invite.
  if found then
    update mintedcards_private.project_invites
    set accepted_at = now(), completed_at = now(), accepted_by = member where id = i.id;
  end if;
  return i.project_id;
end
$$;

revoke all on function
  public.project_summary(uuid, int),
  public.project_people_by_ids(uuid, uuid[]),
  public.project_mark_sent(uuid, uuid[], boolean, int),
  public.project_delete_people(uuid, uuid[]),
  public.project_add_to_group(uuid, uuid[], uuid),
  public.shared_projects(), public.project_users(), public.project_invites(int, text),
  public.create_project_invite(text, text, text, text, text[], uuid),
  public.copy_project_invite(uuid), public.revoke_project_invite(uuid),
  public.accept_team_invite(text)
from public, anon;
grant execute on function
  public.project_summary(uuid, int),
  public.project_people_by_ids(uuid, uuid[]),
  public.project_mark_sent(uuid, uuid[], boolean, int),
  public.project_delete_people(uuid, uuid[]),
  public.project_add_to_group(uuid, uuid[], uuid),
  public.shared_projects(), public.project_users(), public.project_invites(int, text),
  public.create_project_invite(text, text, text, text, text[], uuid),
  public.copy_project_invite(uuid), public.revoke_project_invite(uuid),
  public.accept_team_invite(text)
to authenticated;

revoke all on function
  public.get_project_invite(text, text), public.start_address_invite(text),
  public.complete_address_invite(text, jsonb)
from public;
grant execute on function
  public.get_project_invite(text, text), public.start_address_invite(text),
  public.complete_address_invite(text, jsonb)
to anon, authenticated;

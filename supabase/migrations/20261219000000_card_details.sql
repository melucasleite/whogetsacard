-- Signer choices are shared within a project. Each card keeps its own text.
create table public.card_signers (
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 60),
  primary key (user_id, name)
);
create unique index card_signers_name on public.card_signers (user_id, lower(name));

create table public.card_details (
  user_id uuid not null,
  person_id uuid not null,
  season int not null check (season between 2000 and 2100),
  signer text not null default '' check (length(signer) <= 60),
  message text not null default '' check (length(message) <= 2000),
  signed boolean not null default false,
  primary key (person_id, season),
  foreign key (person_id, user_id) references public.people(id, user_id) on delete cascade
);
create index card_details_project on public.card_details(user_id, season);

alter table public.card_signers enable row level security;
create policy "project rows" on public.card_signers for all to authenticated
  using (public.can_access_project(user_id))
  with check (public.can_access_project(user_id));
create trigger keep_project before update of user_id on public.card_signers
  for each row execute function mintedcards_private.keep_project();
revoke all on public.card_signers from public, anon;
grant select, insert, update, delete on public.card_signers to authenticated;

alter table public.card_details enable row level security;
create policy "project rows" on public.card_details for all to authenticated
  using (public.can_access_project(user_id))
  with check (public.can_access_project(user_id));
create trigger keep_project before update of user_id on public.card_details
  for each row execute function mintedcards_private.keep_project();
revoke all on public.card_details from public, anon;
grant select, insert, update, delete on public.card_details to authenticated;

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
  ) as printed_seasons,
  array(select c.season from public.card_details c where c.person_id = p.id and c.signed) as signed_seasons,
  (select jsonb_object_agg(c.season, jsonb_build_object('signer', c.signer, 'message', c.message))
    from public.card_details c where c.person_id = p.id) as cards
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
        union
        select c.season from public.card_details c where c.user_id = project
      ) c
    ), '[]'::json),
    'people', (select count(*) from public.people p where p.user_id = project),
    'printed', (
      select count(*) from public.printed_cards r
      where r.user_id = project and r.season = coalesce(for_season, public.current_season())
    ),
    'signed', (
      select count(*) from public.card_details c
      where c.user_id = project and c.signed and c.season = coalesce(for_season, public.current_season())
    ),
    'signers', array(select name from public.card_signers where user_id = project order by lower(name)),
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

-- A bulk toggle must never overwrite the message or assigned signer.
create function public.project_mark_signed(project uuid, ids uuid[], signed boolean, for_season int default null)
returns void language sql security invoker set search_path = ''
as $$
  insert into public.card_details (person_id, user_id, season, signed)
  select p.id, p.user_id, coalesce(for_season, public.current_season()), $3
  from public.people p where p.user_id = project and p.id = any(ids)
  on conflict (person_id, season) do update set signed = excluded.signed;
$$;

create function public.project_save_card(project uuid, recipient uuid, for_season int,
  signer_name text, body text, is_printed boolean, is_signed boolean, is_sent boolean)
returns void language plpgsql security invoker set search_path = ''
as $$
declare
  chosen text := btrim(signer_name);
begin
  if not exists (select from public.people where id = recipient and user_id = project) then
    raise exception 'Recipient is unavailable';
  end if;
  if chosen <> '' then
    insert into public.card_signers(user_id, name) values(project, chosen)
    on conflict do nothing;
    select name into chosen from public.card_signers
      where user_id = project and lower(name) = lower(chosen);
  end if;
  insert into public.card_details(person_id, user_id, season, signer, message, signed)
  values(recipient, project, for_season, chosen, body, is_signed)
  on conflict (person_id, season) do update
    set signer = excluded.signer, message = excluded.message, signed = excluded.signed;
  perform public.project_mark_printed(project, array[recipient], is_printed, for_season);
  perform public.project_mark_sent(project, array[recipient], is_sent, for_season);
end;
$$;

revoke all on function public.project_mark_signed(uuid, uuid[], boolean, int),
  public.project_save_card(uuid, uuid, int, text, text, boolean, boolean, boolean) from public, anon;
grant execute on function public.project_mark_signed(uuid, uuid[], boolean, int),
  public.project_save_card(uuid, uuid, int, text, text, boolean, boolean, boolean) to authenticated;

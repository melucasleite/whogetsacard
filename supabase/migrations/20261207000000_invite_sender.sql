-- An address request says who is asking and what for. The page behind the
-- link shows the sender's name, the recipient's name and the year of the card.
alter table mintedcards_private.project_invites
  add column sender text check (char_length(sender) between 1 and 80);

-- Requests that are already out take the name from the first line of the
-- sender's return address.
update mintedcards_private.project_invites i
set sender = left(btrim(split_part(s.return_address, E'\n', 1), E' \t\r'), 80)
from public.settings s
where s.user_id = i.project_id and i.kind = 'address'
  and btrim(split_part(s.return_address, E'\n', 1), E' \t\r') <> '';

-- A new parameter is a new signature, so the old function has to go first.
drop function public.create_project_invite(text, text, text, text, text[], uuid);
create function public.create_project_invite(
  invite_kind text, invite_label text, invite_country text default null,
  invite_locale text default null, invite_required_fields text[] default '{}',
  invite_recipient uuid default null, invite_sender text default null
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
    project_id, kind, label, country, locale, required_fields, recipient_id, updates_recipient, sender
  ) values (
    owner_id, invite_kind, coalesce(recipient_name, btrim(invite_label)),
    invite_country, invite_locale, invite_required_fields, invite_recipient, invite_recipient is not null,
    case when invite_kind = 'address' then nullif(left(btrim(invite_sender), 80), '') end
  ) returning token into new_token;
  return new_token;
end
$$;

-- The names are only handed out while the request can still be answered.
drop function public.get_project_invite(text, text);
create function public.get_project_invite(invite_token text, invite_kind text)
returns table (
  country text, locale text, status text, accepted boolean, joined_project uuid,
  label text, sender text, year int
)
language sql stable security definer set search_path = ''
as $$
  select i.country, i.locale, mintedcards_private.invite_status(i), i.accepted_at is not null,
         case when i.accepted_by = (select auth.uid()) and exists (
           select 1 from mintedcards_private.project_members m
           where m.project_id = i.project_id and m.member_id = i.accepted_by
         ) then i.project_id end,
         case when i.kind = 'address' and mintedcards_private.invite_status(i) = 'pending' then i.label end,
         case when i.kind = 'address' and mintedcards_private.invite_status(i) = 'pending' then i.sender end,
         extract(year from i.created_at at time zone 'UTC')::int
  from mintedcards_private.project_invites i
  where i.token = invite_token and i.kind = invite_kind
$$;

revoke all on function
  public.create_project_invite(text, text, text, text, text[], uuid, text)
from public, anon;
grant execute on function
  public.create_project_invite(text, text, text, text, text[], uuid, text)
to authenticated;

revoke all on function public.get_project_invite(text, text) from public;
grant execute on function public.get_project_invite(text, text) to anon, authenticated;

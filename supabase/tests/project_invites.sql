-- Run with psql and ON_ERROR_STOP against a database with all migrations.
begin;

create function public.assert_invite_test(result boolean, description text)
returns void language plpgsql as $$
begin
  if result is distinct from true then raise exception 'Invite test failed: %', description; end if;
end
$$;

\set owner '10000000-0000-0000-0000-000000000001'
\set teammate '10000000-0000-0000-0000-000000000002'
\set stranger '10000000-0000-0000-0000-000000000003'

insert into auth.users (id, email) values
  (:'owner', 'invite-owner@example.test'),
  (:'teammate', 'invite-teammate@example.test'),
  (:'stranger', 'invite-stranger@example.test');

set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
insert into public.people (name, country) values ('Existing recipient', 'BR') returning id as existing \gset
insert into public.groups (name) values ('Family') returning id as family \gset
select public.project_add_to_group(:'owner', array[:'existing']::uuid[], :'family');
select public.create_project_invite('address', 'Existing recipient', 'BR', 'pt', array['city', 'region', 'postal_code'], :'existing') as address \gset
select public.create_project_invite('address', 'New recipient', 'JP', 'ja', array['postal_code']) as new_address \gset
select public.create_project_invite('team', 'Test teammate') as team \gset
select public.create_project_invite('team', 'Revoked invite') as revoked_token \gset
select public.create_project_invite('address', 'Expired address', 'ES', 'es') as expired_token \gset
select id as revoked from public.project_invites() where label = 'Revoked invite' \gset
select id as address_id from public.project_invites() where label = 'Existing recipient' \gset
select public.assert_invite_test(public.revoke_project_invite(:'revoked'), 'owner revokes a pending link');
reset role;

update mintedcards_private.project_invites set expires_at = now() - interval '1 day'
where token = :'expired_token';

set local role anon;
select set_config('request.jwt.claim.sub', '', true);
select public.assert_invite_test(
  not has_function_privilege(current_user, 'public.accept_team_invite(text)', 'execute'),
  'anonymous visitors cannot accept team invites'
);
select public.assert_invite_test(
  not has_table_privilege(current_user, 'public.people', 'select'),
  'anonymous visitors cannot read the address book'
);
select public.assert_invite_test(
  (select country = 'BR' and locale = 'pt' and not accepted and joined_project is null
   from public.get_project_invite(:'address', 'address')),
  'an address link exposes locale and status only'
);
select public.assert_invite_test(
  not exists (select from public.get_project_invite(:'address', 'team')),
  'address links and team links are distinct'
);
select public.assert_invite_test(
  not public.complete_address_invite(:'address', '{"name":"Changed Name","line1":"Rua de Teste"}'),
  'address submission requires acceptance'
);
select public.assert_invite_test(public.start_address_invite(:'address'), 'recipient accepts address invite');
select public.assert_invite_test(
  (select accepted and status = 'pending' from public.get_project_invite(:'address','address')),
  'acceptance and completion are recorded separately'
);
select public.assert_invite_test(
  not has_schema_privilege(current_user, 'mintedcards_private', 'usage'),
  'anonymous visitors cannot look up unshared tokens at rest'
);
select set_config('mintedcards.test_address', :'address', true);
do $$
begin
  perform public.complete_address_invite(
    current_setting('mintedcards.test_address'),
    '{"name":"Changed Name","line1":"Rua de Teste"}'
  );
  raise exception 'An address missing its required country fields was accepted';
exception when check_violation then null;
end
$$;
select public.assert_invite_test(
  public.complete_address_invite(
    :'address',
    '{"name":"Changed Name","line1":"Rua de Teste, 22","city":"São Paulo","region":"SP","postal_code":"01310-200","user_id":"10000000-0000-0000-0000-000000000003","country":"US"}'
  ),
  'recipient saves a complete address'
);
select public.assert_invite_test(
  not public.complete_address_invite(:'address', '{"name":"Duplicate","line1":"Rua B"}'),
  'address link cannot be reused'
);
select public.assert_invite_test(not public.start_address_invite(:'expired_token'), 'expired address link cannot be accepted');
select public.assert_invite_test(public.start_address_invite(:'new_address'), 'new address invite can be accepted');
select public.assert_invite_test(
  public.complete_address_invite(:'new_address', '{"name":"新規 宛先","line1":"架空町1丁目","postal_code":"100-0001"}'),
  'new address is added without an account'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', :'stranger', true);
select public.assert_invite_test(
  (select count(*) = 0 from public.people where user_id = :'owner'),
  'unrelated accounts cannot read other projects'
);
select public.assert_invite_test(
  public.copy_project_invite(:'address_id') is null and not public.revoke_project_invite(:'address_id'),
  'unrelated accounts cannot copy or revoke other projects’ invites'
);
select public.assert_invite_test(
  public.accept_team_invite(:'revoked_token') is null,
  'revoked team link cannot be redeemed'
);

select set_config('request.jwt.claim.sub', :'teammate', true);
insert into public.people (name) values ('Personal recipient') returning id as personal \gset
select public.assert_invite_test(public.accept_team_invite(:'team') = :'owner'::uuid, 'teammate joins correct project');
select public.assert_invite_test(public.accept_team_invite(:'team') = :'owner'::uuid, 'team acceptance is idempotent for the same account');
select public.assert_invite_test((select id = :'owner'::uuid from public.shared_projects()), 'project appears in teammate’s switcher');
select public.assert_invite_test(
  (select count(*) = 1 from public.people_list where id = :'existing' and name = 'Changed Name'
    and country = 'BR' and user_id = :'owner' and group_ids @> array[:'family']::uuid[]),
  'address update preserves owner, country and groups'
);
select public.project_mark_sent(:'owner', array[:'existing', :'personal']::uuid[], true, 2025);
select public.assert_invite_test(
  (select count(*) = 1 from public.sent_cards where user_id = :'owner' and season = 2025),
  'teammate can mark cards sent in the shared project'
);
select public.assert_invite_test(
  (select count(*) = 0 from public.sent_cards where user_id = :'teammate'),
  'shared project writes do not touch personal records'
);
select public.project_mark_printed(:'owner', array[:'existing', :'personal']::uuid[], true, 2025);
select public.assert_invite_test(
  (select count(*) = 1 from public.printed_cards where user_id = :'owner' and season = 2025) and
  (select count(*) = 0 from public.printed_cards where user_id = :'teammate'),
  'teammate can mark envelopes printed in the shared project, and only there'
);
select public.assert_invite_test(
  (select printed_seasons = array[2025] and sent_seasons = array[2025]
   from public.people_list where id = :'existing') and
  (public.project_summary(:'owner', 2025) ->> 'printed')::int = 1 and
  (public.project_summary(:'owner', 2024) ->> 'printed')::int = 0,
  'a printed envelope shows in the list and in that year’s numbers'
);
select public.project_mark_printed(:'owner', array[:'existing']::uuid[], false, 2025);
select public.assert_invite_test(
  (select count(*) = 0 from public.printed_cards where user_id = :'owner') and
  (select count(*) = 1 from public.sent_cards where user_id = :'owner' and season = 2025),
  'printed and sent are ticked separately'
);
select public.assert_invite_test(
  (public.project_summary(:'owner', 2025) ->> 'people')::int = 2 and
  (public.address_book_summary(2025) ->> 'people')::int = 1,
  'shared and personal queries stay separate'
);
select public.assert_invite_test(
  (select count(*) = 1 from public.project_people_by_ids(:'owner', array[:'existing', :'personal']::uuid[])),
  'print selection cannot cross projects'
);
select public.assert_invite_test(
  (select count(*) = 0 from public.project_users()) and (select count(*) = 0 from public.project_invites()),
  'editors cannot see another project’s roster or invites'
);

select set_config('request.jwt.claim.sub', :'stranger', true);
select public.assert_invite_test(public.accept_team_invite(:'team') is null, 'a second account cannot reuse a used team link');
select public.project_mark_printed(:'owner', array[:'existing']::uuid[], true, 2025);
select public.assert_invite_test(
  (select count(*) = 0 from public.printed_cards),
  'unrelated accounts cannot mark another project’s envelopes printed'
);
select set_config('request.jwt.claim.sub', :'owner', true);
select public.assert_invite_test(
  (select id = :'teammate'::uuid and email = 'invite-teammate@example.test' from public.project_users()),
  'owner sees the joined teammate in Users'
);
select public.assert_invite_test(
  (select status = 'completed' and accepted_at is not null and completed_at is not null
   from public.project_invites(invite_kind => 'team') where label = 'Test teammate'),
  'owner sees team acceptance and completion in Invites'
);

rollback;

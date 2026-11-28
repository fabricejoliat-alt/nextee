begin;

-- Also records the origin of this transition in the existing roster audit snapshots.
alter table public.academy_roster_entries add column automatically_activated_at timestamptz;

create function public.activate_ready_roster(p_player uuid, p_academy uuid)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare
  entry public.academy_roster_entries%rowtype;
  saved_actor text := current_setting('activitee.actor_id', true);
begin
  -- Lock before reading readiness so concurrent final approvals see each other.
  for entry in select * from public.academy_roster_entries
    where player_id=p_player and (p_academy is null or academy_id=p_academy)
      and status='pending' order by id for update
  loop
    if entry.origin_type='activitee_club' and (entry.source_approved_at is null or not exists (
      select 1 from public.organization_relationships
      where source_organization_id=entry.academy_id and target_organization_id=entry.origin_organization_id
        and status='active' and player_request_enabled
    )) then continue; end if;
    if public.organization_player_authorized(entry.academy_id,p_player) is not true
      or public.organization_actor_legal_ready(entry.academy_id,p_player) is not true then continue; end if;

    -- The original roster request authorizes this automatic activation.
    perform set_config('activitee.actor_id',entry.created_by::text,true);
    update public.academy_roster_entries set status='active', revision=revision+1,
      joined_at=coalesce(joined_at,now()), automatically_activated_at=now() where id=entry.id;
    perform set_config('activitee.actor_id',coalesce(saved_actor,''),true);
  end loop;
end $$;

create function public.recheck_pending_roster() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if tg_table_name='legal_current_state' then
    perform public.activate_ready_roster(new.beneficiary_id,new.club_scope);
  elsif tg_table_name='organization_members' then
    perform public.activate_ready_roster(new.user_id,new.organization_id);
  elsif tg_table_name='organization_relationships' then
    perform public.activate_ready_roster(r.player_id,r.academy_id)
      from public.academy_roster_entries r where r.academy_id=new.source_organization_id
        and r.origin_organization_id=new.target_organization_id and r.status='pending'
        and r.source_approved_at is not null order by r.id;
  else
    perform public.activate_ready_roster(new.player_id,new.academy_id);
  end if;
  return null;
end $$;

revoke all on function public.activate_ready_roster(uuid,uuid), public.recheck_pending_roster()
  from public, anon, authenticated, service_role;

-- Evaluate after the other consent and membership triggers have synchronized their state.
create constraint trigger roster_readiness_after_decision after insert or update on public.legal_current_state
  deferrable initially deferred for each row execute function public.recheck_pending_roster();
create constraint trigger roster_readiness_after_membership after insert or update of player_consent_status,is_active,role
  on public.organization_members deferrable initially deferred for each row
  when (new.role='player' and new.is_active) execute function public.recheck_pending_roster();
create constraint trigger roster_readiness_after_request after insert or update of source_approved_at on public.academy_roster_entries
  deferrable initially deferred for each row when (new.status='pending') execute function public.recheck_pending_roster();

create constraint trigger roster_readiness_after_partnership after insert or update of status,player_request_enabled
  on public.organization_relationships deferrable initially deferred for each row
  when (new.status='active' and new.player_request_enabled) execute function public.recheck_pending_roster();

-- Existing requests follow the same guarded transition as new ones.
do $$ declare r record; begin
  for r in select player_id,academy_id from public.academy_roster_entries where status='pending' order by id loop
    perform public.activate_ready_roster(r.player_id,r.academy_id);
  end loop;
end $$;

commit;

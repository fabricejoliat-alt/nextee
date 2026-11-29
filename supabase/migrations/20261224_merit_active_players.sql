begin;

-- Patch only eligibility, retaining the installed scoring rules, caller checks and grants.
do $migration$
declare
  definition text := pg_get_functiondef('public.om_ranking_snapshot_business(uuid,date,date)'::regprocedure);
  previous_selection text := $previous$  eligible_players as (
    select distinct cm.user_id as player_id
    from public.club_members cm
    where cm.club_id = p_org_id
      and cm.role = 'player'
      and cm.is_active = true
      and coalesce(cm.is_performance, false) = true
  ),
  players_raw as (
    select tn.player_id as player_id from tour_net tn
    union
    select tb.player_id as player_id from tour_brut tb
    union
    select bo.player_id as player_id from bonus bo
  ),
  players as (
    select pr.player_id
    from players_raw pr
    join eligible_players ep on ep.player_id = pr.player_id
  ),
$previous$;
  active_players text := $players$  players as (
    select distinct cm.user_id as player_id
    from public.club_members cm
    join public.profiles profile on profile.id = cm.user_id
    where cm.club_id = p_org_id
      and cm.role = 'player'
      and cm.is_active
      and not exists (
        select 1 from public.academy_roster_entries roster
        where roster.academy_id = cm.club_id and roster.player_id = cm.user_id
          and roster.status in ('suspended', 'ended')
      )
  ),
$players$;
begin
  if strpos(definition, previous_selection) = 0 then
    raise exception 'Unexpected merit ranking definition: verify the installed player selection';
  end if;
  execute replace(definition, previous_selection, active_players);
end
$migration$;

commit;

begin;
-- Manual stage changes are reserved for the manager. Existing awards stay intact.
create or replace function public.set_junior_stage(p_actor uuid,p_org uuid,p_player uuid,p_stage text)
returns void language plpgsql set search_path=public,pg_temp as $$
declare
  h numeric;
  previous public.junior_passports;
  manager boolean;
begin
  if p_stage is null or p_stage not in ('learning','Bronze','Argent','Or','ap') then raise exception 'Invalid stage'; end if;
  select handicap into h from public.profiles where id=p_player for update;
  if not found or not exists(select 1 from public.club_members m join public.organizations o on o.id=m.club_id
    where m.user_id=p_player and m.club_id=p_org and m.role='player' and o.org_type='club' and upper(o.country_code)='CH')
    then raise exception 'Invalid club' using errcode='42501'; end if;
  manager:=exists(select 1 from public.club_members where user_id=p_actor and club_id=p_org and role='manager' and is_active)
    or exists(select 1 from public.app_admins where user_id=p_actor);
  select * into previous from public.junior_passports where player_id=p_player and organization_id=p_org for update;
  if not manager then raise exception 'Stage locked' using errcode='42501'; end if;
  if p_stage<>'ap' and exists(select 1 from public.junior_passports where player_id=p_player and organization_id<>p_org and status='ap')
    then raise exception 'AP déjà confirmée dans un autre club.' using errcode='23514'; end if;
  insert into public.junior_passports(organization_id,player_id,status,medal,prior_handicap,updated_by)
    values(p_org,p_player,case when p_stage='ap' then 'ap' else 'learning' end,
      case when p_stage='ap' then previous.medal when p_stage<>'learning' then p_stage end,
      case when previous.status='learning' then previous.prior_handicap else h end,p_actor)
    on conflict(organization_id,player_id) do update set status=excluded.status,medal=excluded.medal,
      prior_handicap=excluded.prior_handicap,updated_by=p_actor,updated_at=now();
  update public.profiles set handicap=case when p_stage='ap' then case when previous.status='learning' then previous.prior_handicap else h end end
    where id=p_player;
end $$;

-- Serialize writes for one passport. A stale form cannot change a completed
-- medal, nor submit the next level before all eleven distinct skills pass.
create function public.check_junior_workshop_level() returns trigger
language plpgsql set search_path=public,pg_temp as $$
declare
  stages constant text[] := array['Bronze','Argent','Or'];
  awarded text;
  stage text;
begin
  select medal into awarded from public.junior_passports
    where organization_id=new.organization_id and player_id=new.player_id and status='learning' for update;
  if not found then raise exception 'Passeport fermé' using errcode='23514'; end if;
  foreach stage in array stages loop
    if array_position(stages,stage) <= coalesce(array_position(stages,awarded),0) then continue; end if;
    if (select count(*) from public.junior_passport_marks
      where organization_id=new.organization_id and player_id=new.player_id and level=stage and passed) < 11 then
      if stage=new.level then return new; end if;
      exit;
    end if;
  end loop;
  raise exception 'Niveau verrouillé' using errcode='23514';
end $$;
revoke all on function public.check_junior_workshop_level() from public,anon,authenticated;
-- Drop only the old marks check. Practice keeps its separate open-passport check.
drop trigger junior_passport_open_mark on public.junior_passport_marks;
create trigger junior_passport_open_mark before insert or update of level,skill,passed,score,holes
on public.junior_passport_marks for each row execute function public.check_junior_workshop_level();
commit;

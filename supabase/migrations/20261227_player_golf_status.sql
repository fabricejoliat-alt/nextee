begin;
alter table public.junior_passports add column medal text check(medal in ('Bronze','Argent','Or'));
alter table public.junior_passports add column prior_handicap numeric;
alter table public.player_handicap_history add column manager_entry boolean not null default false;

-- A medal records an existing award without fabricating individual test scores.
create function public.set_junior_stage(p_actor uuid,p_org uuid,p_player uuid,p_stage text)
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
  if not manager and (h is not null or p_stage='ap' or previous.status is not distinct from 'ap'
    or not exists(select 1 from public.club_members where user_id=p_actor and club_id=p_org and role='coach' and is_active))
    then raise exception 'Stage locked' using errcode='42501'; end if;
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
revoke all on function public.set_junior_stage(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.set_junior_stage(uuid,uuid,uuid,text) to service_role;

create function public.save_golf_handicap(p_actor uuid,p_org uuid,p_player uuid,p_action text,p_entry uuid,p_date date,p_value numeric,p_note text)
returns numeric language plpgsql set search_path=public,pg_temp as $$
declare
  h numeric;
  today date:=(now() at time zone 'Europe/Zurich')::date;
  training boolean;
begin
  select handicap into h from public.profiles where id=p_player for update;
  if not found then raise exception 'Unknown player' using errcode='P0002'; end if;
  training:=h is null and exists(select 1 from public.club_members m join public.organizations o on o.id=m.club_id
    where m.user_id=p_player and m.role='player' and o.org_type='club' and upper(o.country_code)='CH')
    and not exists(select 1 from public.junior_passports where player_id=p_player and status='ap');
  if p_org is null then
    if p_actor is distinct from p_player or h is null then raise exception 'Handicap locked' using errcode='42501'; end if;
  elsif not exists(select 1 from public.club_members where user_id=p_player and club_id=p_org and role='player')
    or not (exists(select 1 from public.club_members where user_id=p_actor and club_id=p_org and role='manager' and is_active)
      or exists(select 1 from public.app_admins where user_id=p_actor)) then
    raise exception 'Forbidden' using errcode='42501';
  end if;
  if p_action in ('create','edit') and (p_date is null or p_date>today or p_value is null or p_value not between -10 and 54)
    then raise exception 'Date ou handicap invalide.' using errcode='22023'; end if;
  if training and p_action='create' then raise exception 'Confirmez d’abord l’AP.' using errcode='23514'; end if;
  if p_action='create' then
    insert into public.player_handicap_history(user_id,effective_date,value,note,created_by,manager_entry)
      values(p_player,p_date,p_value,p_note,p_actor,p_org is not null);
  elsif p_action='edit' then
    update public.player_handicap_history set effective_date=p_date,value=p_value,note=p_note,manager_entry=p_org is not null
      where id=p_entry and user_id=p_player;
    if not found then raise exception 'Entry missing' using errcode='P0002'; end if;
  elsif p_action='delete' then
    delete from public.player_handicap_history where id=p_entry and user_id=p_player;
    if not found then raise exception 'Entry missing' using errcode='P0002'; end if;
  else raise exception 'Invalid action' using errcode='22023'; end if;
  select value into h from public.player_handicap_history where user_id=p_player and effective_date<=today order by effective_date desc limit 1;
  if training then
    update public.junior_passports set prior_handicap=h where player_id=p_player and status='learning';
    return null;
  end if;
  update public.profiles set handicap=h where id=p_player;
  return h;
end $$;
revoke all on function public.save_golf_handicap(uuid,uuid,uuid,text,uuid,date,numeric,text) from public,anon,authenticated;
grant execute on function public.save_golf_handicap(uuid,uuid,uuid,text,uuid,date,numeric,text) to service_role;

-- Only authenticated server routes may set an index or write its history.
create function public.protect_golf_handicap() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
  if current_user in ('anon','authenticated') and new.handicap is distinct from old.handicap then
    raise exception 'Use handicap history' using errcode='42501';
  end if;
  return new;
end $$;
create trigger protect_golf_handicap before update of handicap on public.profiles
for each row execute function public.protect_golf_handicap();
revoke insert,update,delete on public.player_handicap_history from anon,authenticated;
commit;

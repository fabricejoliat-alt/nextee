begin;
-- The legacy Sion club predates the organization country field.
update public.organizations set country_code='CH'
where name='Golf Club de Sion' and org_type='club' and country_code is null;
create table public.junior_passports (
  organization_id uuid references public.organizations on delete cascade,
  player_id uuid references public.profiles on delete cascade,
  status text not null check(status in ('learning','ap')),
  updated_by uuid references public.profiles on delete set null,
  updated_at timestamptz not null default now(),
  primary key(organization_id,player_id)
);
create table public.junior_passport_marks (
  organization_id uuid not null, player_id uuid not null,
  level text not null check(level in ('Bronze','Argent','Or')),
  skill text not null check(skill in ('putting','chip','pitch','bunker','long','rules','course','balance','rope','throw','core')),
  passed boolean not null, score integer, holes jsonb, credited_by text not null,
  coach_id uuid references public.profiles on delete set null, updated_at timestamptz not null default now(),
  primary key(organization_id,player_id,level,skill),
  foreign key(organization_id,player_id) references public.junior_passports on delete cascade
);
create table public.junior_passport_practice (
  organization_id uuid not null, player_id uuid not null, level text not null, skill text not null,
  primary key(organization_id,player_id,level,skill),
  foreign key(organization_id,player_id) references public.junior_passports on delete cascade
);
alter table public.junior_passports enable row level security;
alter table public.junior_passport_marks enable row level security;
alter table public.junior_passport_practice enable row level security;
revoke all on public.junior_passports,public.junior_passport_marks,public.junior_passport_practice from public,anon,authenticated;
grant select,insert,update,delete on public.junior_passports,public.junior_passport_marks,public.junior_passport_practice to service_role;

-- The web routes and authenticated database clients enforce the same AP gate.
create function public.junior_passport_legacy_write() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
declare subject uuid;
begin
  subject:=case when tg_op='DELETE' then old.player_id else new.player_id end;
  if exists(select 1 from public.club_members m join public.organizations o on o.id=m.club_id
      where m.user_id=subject and m.role='player' and m.is_active and o.org_type='club' and upper(o.country_code)='CH')
    and exists(select 1 from public.profiles where id=subject and handicap is null)
    and not exists(select 1 from public.junior_passports where player_id=subject and status='ap') then
    raise exception 'AP requise pour les validations classiques' using errcode='42501';
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
revoke all on function public.junior_passport_legacy_write() from public;
create trigger junior_passport_classic_gate before insert or update on public.player_validation_attempts
for each row execute function public.junior_passport_legacy_write();

-- Serialize closing a passport and validating the last exercise.
create function public.junior_passport_open_check() returns trigger
language plpgsql set search_path=public,pg_temp as $$
begin
  perform 1 from public.junior_passports where organization_id=new.organization_id and player_id=new.player_id and status='learning' for share;
  if not found then raise exception 'Passeport fermé' using errcode='23514'; end if;
  return new;
end $$;
create trigger junior_passport_open_mark before insert or update on public.junior_passport_marks
for each row execute function public.junior_passport_open_check();
create trigger junior_passport_open_practice before insert on public.junior_passport_practice
for each row execute function public.junior_passport_open_check();
-- Save a manager's final result and attest the AP in one transaction.
create function public.junior_passport_finish(p_mark jsonb) returns void
language plpgsql set search_path=public,pg_temp as $$
declare m public.junior_passport_marks;
begin
  m:=jsonb_populate_record(null::public.junior_passport_marks,p_mark);
  if m.level<>'Or' or not m.passed then raise exception 'Le dernier défi Or doit être réussi'; end if;
  perform 1 from public.junior_passports where organization_id=m.organization_id and player_id=m.player_id and status='learning' for update;
  if not found then raise exception 'Passeport fermé'; end if;
  insert into public.junior_passport_marks select m.*
    on conflict(organization_id,player_id,level,skill) do update set passed=excluded.passed,score=excluded.score,
    holes=excluded.holes,credited_by=excluded.credited_by,coach_id=excluded.coach_id,updated_at=excluded.updated_at;
  if (select count(*) from public.junior_passport_marks where organization_id=m.organization_id and player_id=m.player_id and passed)<>33
    then raise exception 'Les trois niveaux doivent être complets'; end if;
  update public.junior_passports set status='ap',updated_by=m.coach_id,updated_at=now() where organization_id=m.organization_id and player_id=m.player_id;
end $$;
revoke all on function public.junior_passport_finish(jsonb) from public,anon,authenticated;
grant execute on function public.junior_passport_finish(jsonb) to service_role;
commit;

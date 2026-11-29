create table if not exists public.om_age_category_overrides (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  player_id uuid not null references public.profiles(id) on delete cascade,
  season_year integer not null,
  category text not null check (category in ('U10','U12','U14','U18')),
  primary key (organization_id, player_id, season_year)
);
alter table public.om_age_category_overrides enable row level security;
revoke all on public.om_age_category_overrides from public, anon, authenticated;

-- Classify the authorized snapshot without exposing players' birth dates.
create or replace function public.get_manager_om_ranking_v1(p_club_id uuid,p_from date,p_to date,p_player_id uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  snapshot jsonb;
  ranked_rows jsonb;
begin
  if public.legal_required_direct_access(p_club_id) is not true then
    raise exception 'Legal validation required';
  end if;
  snapshot := public.get_manager_om_ranking_v1_business(p_club_id,p_from,p_to,p_player_id);
  if p_player_id is not null then return snapshot; end if;

  select coalesce(jsonb_agg(r.entry || jsonb_build_object('age_category',
    coalesce(o.category, case when age.years between 0 and 10 then 'U10'
         when age.years between 11 and 12 then 'U12'
         when age.years between 13 and 14 then 'U14'
         when age.years between 15 and 18 then 'U18' end)
  ) order by r.position), '[]'::jsonb) into ranked_rows
  from jsonb_array_elements(snapshot->'rows') with ordinality as r(entry,position)
  left join public.profiles p on p.id = (r.entry->>'player_id')::uuid
  left join public.om_age_category_overrides o on o.organization_id=p_club_id and o.player_id=p.id and o.season_year=extract(year from p_to)
  cross join lateral (select extract(year from p_to) - extract(year from p.birth_date) as years) age;

  return jsonb_set(snapshot,'{rows}',ranked_rows) || jsonb_build_object('logo_url',
    (select settings->>'logoUrl' from public.organization_settings where organization_id=p_club_id));
end $$;

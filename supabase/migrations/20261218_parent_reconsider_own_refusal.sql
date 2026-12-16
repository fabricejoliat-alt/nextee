begin;

-- Shared by the Parent screen and the locked decision transaction.
create or replace function public.reconsiderable_parent_refusals(p_actor uuid, p_decisions uuid[])
returns setof uuid language sql stable set search_path = public as $$
  select s.decision_id
  from public.legal_current_state s
  join public.legal_decisions own on own.id = s.decision_id
  join public.legal_documents d on d.id = s.document_id
  where s.decision_id = any(p_decisions) and s.conflict and s.decision = 'refused'
    and d.kind = 'parent_authorization' and d.purpose_key = 'service.parent_authorization'
    and own.actor_id = p_actor and own.beneficiary_id <> p_actor and own.source = 'user_flow'
    and own.authority_snapshot->>'role' = 'parent'
    and not exists (
      select 1 from public.legal_decisions objection
      where objection.document_id = s.document_id and objection.beneficiary_id = s.beneficiary_id
        and objection.club_id is not distinct from s.club_scope
        and (objection.decision = 'withdrawn' or (objection.decision = 'refused'
          and (objection.actor_id <> p_actor or objection.source <> 'user_flow')))
        and not exists (
          select 1 from public.legal_conflict_resolutions review
          where review.document_id = s.document_id and review.beneficiary_id = s.beneficiary_id
            and review.club_scope is not distinct from s.club_scope and review.resolved_at > objection.decided_at
        )
    )
$$;
revoke all on function public.reconsiderable_parent_refusals(uuid,uuid[]) from public, anon, authenticated;
grant execute on function public.reconsiderable_parent_refusals(uuid,uuid[]) to service_role;

do $migration$
declare
  definition text := pg_get_functiondef('public.decide_legal_document(uuid,uuid,text,uuid,text)'::regprocedure);
  guard text := 'then raise exception ''Withdrawal conflict requires review''; end if;';
  sticky text := 'else legal_current_state.conflict end';
begin
  if strpos(definition,'public.reconsiderable_parent_refusals') > 0 then return; end if;
  if strpos(definition,guard) = 0 or strpos(definition,sticky) = 0
    or strpos(definition,'previous.conflict') = 0 then
    raise exception 'Unexpected legal decision conflict checks';
  end if;
  definition := replace(definition,guard,
    'and not (p_decision=''authorized'' and p.actor_role=''parent'' and previous.decision_id in
        (select public.reconsiderable_parent_refusals(p_actor,array[previous.decision_id]))) ' || guard);
  -- A positive decision reached here only after the conflict guard passed.
  definition := replace(definition,sticky,'when excluded.decision=''authorized'' then false ' || sticky);
  execute definition;
end $migration$;
commit;

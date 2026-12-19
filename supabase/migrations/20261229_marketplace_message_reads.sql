begin;

create table public.marketplace_message_reads (
  message_id uuid not null references public.marketplace_contact_messages(id) on delete cascade,
  viewer_id uuid not null references public.profiles(id) on delete cascade,
  primary key (message_id, viewer_id)
);
alter table public.marketplace_message_reads enable row level security;
revoke all on public.marketplace_message_reads from public, anon, authenticated;
grant select, insert on public.marketplace_message_reads to service_role;

-- Before inbox receipts, a read notification was the only recorded sign of a read.
insert into public.marketplace_message_reads (message_id, viewer_id)
select m.id, r.user_id from public.marketplace_contact_messages m
join public.notification_recipients r on r.notification_id = m.notification_id
join public.profiles p on p.id = r.user_id
where r.is_read
on conflict do nothing;

create function public.marketplace_unread_message_count(p_viewer uuid, p_recipient uuid, p_clubs uuid[])
returns bigint language sql stable set search_path = '' as $$
  select count(*) from public.marketplace_contact_messages m
  where m.recipient_id = p_recipient and m.club_id = any(p_clubs) and m.recipient_deleted_at is null
    and not exists (select 1 from public.marketplace_message_reads r where r.message_id = m.id and r.viewer_id = p_viewer);
$$;

create function public.mark_marketplace_messages_read(p_viewer uuid, p_recipient uuid, p_clubs uuid[], p_messages uuid[])
returns void language sql set search_path = '' as $$
  insert into public.marketplace_message_reads (message_id, viewer_id)
  select m.id, p_viewer from public.marketplace_contact_messages m
  where m.id = any(p_messages) and m.recipient_id = p_recipient and m.club_id = any(p_clubs) and m.recipient_deleted_at is null
  on conflict do nothing;
$$;

revoke all on function public.marketplace_unread_message_count(uuid, uuid, uuid[]),
  public.mark_marketplace_messages_read(uuid, uuid, uuid[], uuid[]) from public, anon, authenticated;
grant execute on function public.marketplace_unread_message_count(uuid, uuid, uuid[]),
  public.mark_marketplace_messages_read(uuid, uuid, uuid[], uuid[]) to service_role;

-- A parent's own receipts must also be erased when their child's inbox is retained.
do $$
declare
  definition text := pg_get_functiondef('public.erase_account_data(uuid,uuid)'::regprocedure);
  marker text := '"marketplace_contact_messages":["sender_id","recipient_id"],';
begin
  if strpos(definition, marker) = 0 then raise exception 'Marketplace account erasure classification changed'; end if;
  execute replace(definition, marker, marker || '"marketplace_message_reads":["viewer_id"],');
end $$;

notify pgrst, 'reload schema';
commit;

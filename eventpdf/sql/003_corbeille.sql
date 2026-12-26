-- EventPDF : corbeille. Un PDF supprimé garde sa fiche et son fichier 30 jours, sans occuper de place
-- (slot vide), puis la fonction Supabase eventpdf-purge l'efface (appelée chaque nuit par pg_cron).

alter table public.ep_documents add column deleted_at timestamptz;
alter table public.ep_documents alter column slot drop not null;
alter table public.ep_documents add constraint ep_documents_slot_or_trash check ((slot is null) = (deleted_at is not null));
create index ep_documents_trash on public.ep_documents (deleted_at) where deleted_at is not null;

-- la date de suppression vient du serveur, et la place est libérée en même temps
create function public.ep_documents_trash() returns trigger language plpgsql set search_path to '' as $$
begin
  if new.deleted_at is not null then
    new.deleted_at := case when tg_op = 'UPDATE' and old.deleted_at is not null then old.deleted_at else now() end;
    new.slot := null;
  end if;
  return new;
end $$;
create trigger ep_documents_trash before insert or update on public.ep_documents
  for each row execute function public.ep_documents_trash();
revoke execute on function public.ep_documents_trash() from public, anon, authenticated;

grant select, delete on public.ep_documents to service_role;

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
select cron.schedule('eventpdf-purge', '17 3 * * *',
  $$select net.http_post(url := 'https://rwsfkihoudtfobeiumrx.supabase.co/functions/v1/eventpdf-purge', body := '{}'::jsonb, timeout_milliseconds := 60000)$$);

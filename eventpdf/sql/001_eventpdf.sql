-- EventPDF : billets, cartes cadeaux et autres PDF temporaires (projet Supabase aimeri-unique).
-- Une ligne par PDF, 6 au plus par compte : slot de 1 à 6, unique par compte.

create table public.ep_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  slot smallint not null check (slot between 1 and 6),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  type text not null check (type in ('billet','carte_cadeau','autre')),
  expires_on date not null,
  file_path text not null unique,
  file_size integer not null check (file_size between 1 and 10485760),
  created_at timestamptz not null default now(),
  constraint ep_documents_own_path check (split_part(file_path, '/', 1) = user_id::text),
  constraint ep_documents_slot_unique unique (user_id, slot)
);
alter table public.ep_documents enable row level security;
revoke all on public.ep_documents from anon, authenticated;
grant select, insert, update, delete on public.ep_documents to authenticated;

create policy ep_documents_select_own on public.ep_documents for select to authenticated using ((select auth.uid()) = user_id);
create policy ep_documents_insert_own on public.ep_documents for insert to authenticated with check ((select auth.uid()) = user_id);
create policy ep_documents_update_own on public.ep_documents for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy ep_documents_delete_own on public.ep_documents for delete to authenticated using ((select auth.uid()) = user_id);
create policy app_access_gate on public.ep_documents as restrictive for all to authenticated
  using (public.has_app_access('eventpdf')) with check (public.has_app_access('eventpdf'));

-- Fichiers : bucket privé, PDF seulement, 10 Mo, un dossier par compte
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('eventpdf-files', 'eventpdf-files', false, 10485760, array['application/pdf']);

create policy eventpdf_files_select_own on storage.objects for select to authenticated
  using (bucket_id = 'eventpdf-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy eventpdf_files_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'eventpdf-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy eventpdf_files_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'eventpdf-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy app_access_gate_eventpdf_files on storage.objects as restrictive for all to authenticated
  using (bucket_id <> 'eventpdf-files' or public.has_app_access('eventpdf'))
  with check (bucket_id <> 'eventpdf-files' or public.has_app_access('eventpdf'));

-- Portail : EventPDF gérée depuis la roue crantée comme les autres apps
create or replace function public._portail_managed_app(p_app text)
 returns boolean language sql immutable set search_path to ''
as $function$ select p_app in ('aimeri-todo','sport-track','ideel-like','talks','eventpdf') $function$;

create or replace function public._app_item_count(p_app text, p_user uuid)
 returns bigint language sql stable set search_path to ''
as $function$
  select case p_app
    when 'aimeri-todo' then (select count(*) from public.tasks where user_id = p_user)
    when 'sport-track' then (select count(*) from public.st_sessions where user_id = p_user)
    when 'ideel-like'  then (select count(*) from ideel.subscriptions where user_id = p_user)
                          + (select count(*) from ideel.budget_entries where user_id = p_user)
    when 'talks'       then (select count(*) from public.bn_themes where owner = p_user)
    when 'eventpdf'    then (select count(*) from public.ep_documents where user_id = p_user)
    else 0 end
$function$;

create or replace function public.admin_user_files(p_app text, p_user uuid)
 returns table(bucket text, name text) language plpgsql stable security definer set search_path to ''
as $function$
declare v_bucket text := case p_app when 'aimeri-todo' then 'task-attachments' when 'ideel-like' then 'ideel-images' when 'eventpdf' then 'eventpdf-files' end;
begin
  if not public.is_portail_admin() then raise exception 'Réservé à l''administrateur' using errcode = 'insufficient_privilege'; end if;
  if v_bucket is null then return; end if;
  return query select o.bucket_id::text, o.name::text from storage.objects o
    where o.bucket_id = v_bucket and o.name like p_user::text || '/%';
end $function$;

create or replace function public.admin_account_files(p_user uuid)
 returns table(bucket text, name text) language plpgsql stable security definer set search_path to ''
as $function$
begin
  if not public.is_portail_admin() then raise exception 'Réservé à l''administrateur' using errcode = 'insufficient_privilege'; end if;
  return query select o.bucket_id::text, o.name::text from storage.objects o
    where o.bucket_id in ('task-attachments','ideel-images','eventpdf-files') and o.name like p_user::text || '/%';
end $function$;

create or replace function public.admin_remove_user(p_app text, p_user uuid)
 returns void language plpgsql security definer set search_path to ''
as $function$
begin
  if not public.is_portail_admin() then raise exception 'Réservé à l''administrateur' using errcode = 'insufficient_privilege'; end if;
  if p_user = auth.uid() then raise exception 'Tu ne peux pas te retirer toi-même' using errcode = 'check_violation'; end if;
  if p_app = 'aimeri-todo' then
    delete from public.tasks where user_id = p_user;
  elsif p_app = 'sport-track' then
    delete from public.st_session_values v using public.st_sessions s where v.session_id = s.id and s.user_id = p_user;
    delete from public.st_sessions where user_id = p_user;
    delete from public.st_exercise_activities where user_id = p_user;
    delete from public.st_metrics where user_id = p_user;
    delete from public.st_activities where user_id = p_user;
    delete from public.st_settings where user_id = p_user;
  elsif p_app = 'ideel-like' then
    delete from ideel.budget_entries where user_id = p_user;
    delete from ideel.budget_categories where user_id = p_user;
    delete from ideel.subscriptions where user_id = p_user;
    delete from ideel.payment_methods where user_id = p_user;
  elsif p_app = 'talks' then
    delete from public.bn_themes where owner = p_user;
    delete from public.bn_base where owner = p_user;
    delete from public.bn_ingest where owner = p_user;
  elsif p_app = 'eventpdf' then
    delete from public.ep_documents where user_id = p_user;
  end if;
  delete from public.app_access where app = p_app and user_id = p_user;
  if not exists (select 1 from public.app_access where user_id = p_user) then
    delete from auth.users where id = p_user;
  end if;
end $function$;

-- Nettoyage des fichiers par l'admin (bouton « Retirer »)
alter policy admin_files_select on storage.objects
  using (bucket_id = any (array['task-attachments','ideel-images','eventpdf-files']) and public.is_portail_admin());
alter policy admin_files_delete on storage.objects
  using (bucket_id = any (array['task-attachments','ideel-images','eventpdf-files']) and public.is_portail_admin());

-- Accès de départ : l'administrateur du portail seulement
insert into public.app_access (user_id, app)
select user_id, 'eventpdf' from public.app_access where app = 'admin'
on conflict do nothing;

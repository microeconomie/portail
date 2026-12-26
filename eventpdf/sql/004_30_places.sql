-- EventPDF : 30 places au lieu de 6, deux nouvelles catégories, repérage des fichiers sans fiche.
alter table public.ep_documents drop constraint ep_documents_slot_check;
alter table public.ep_documents add constraint ep_documents_slot_check check (slot between 1 and 30);
alter table public.ep_documents drop constraint ep_documents_type_check;
alter table public.ep_documents add constraint ep_documents_type_check
  check (type in ('billet','reservation','carte_cadeau','avoir','autre'));

-- fichiers restés sans fiche (réseau coupé pendant un ajout) : effacés par eventpdf-purge après 24 h
create function public.ep_orphan_files() returns table(name text)
 language sql stable security definer set search_path to '' as $$
  select o.name::text from storage.objects o
   where o.bucket_id = 'eventpdf-files' and o.created_at < now() - interval '24 hours'
     and not exists (select 1 from public.ep_documents d where d.file_path = o.name)
   limit 500
$$;
revoke execute on function public.ep_orphan_files() from public, anon, authenticated;
grant execute on function public.ep_orphan_files() to service_role;

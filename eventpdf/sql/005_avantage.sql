-- EventPDF : « Gestion de l'avantage » (solde en euros ou en unités) pour les cartes cadeaux et les avoirs.
-- Retire aussi la catégorie « autre ».
alter table public.ep_documents drop constraint ep_documents_type_check;
alter table public.ep_documents add constraint ep_documents_type_check
  check (type in ('billet','reservation','carte_cadeau','avoir'));

alter table public.ep_documents
  add column benefit_kind text,
  add column benefit_unit text,
  add column benefit_initial numeric(8,2);
alter table public.ep_documents add constraint ep_documents_benefit_check check (
  (benefit_kind is null and benefit_unit is null and benefit_initial is null)
  or (type in ('carte_cadeau','avoir') and benefit_initial is not null and benefit_initial > 0 and (
    (benefit_kind = 'euro' and benefit_unit is null)
    or (benefit_kind = 'unit' and benefit_unit is not null and char_length(btrim(benefit_unit)) between 1 and 24
        and benefit_initial = trunc(benefit_initial)))));

-- une ligne par dépense ou séance utilisée ; solde restant = benefit_initial - somme
create table public.ep_uses (
  id uuid primary key default gen_random_uuid(),
  doc_id uuid not null references public.ep_documents(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  amount numeric(8,2) not null check (amount > 0),
  note text check (char_length(note) <= 60),
  used_on date not null,
  created_at timestamptz not null default now()
);
create index ep_uses_doc on public.ep_uses (doc_id);
create index ep_uses_user on public.ep_uses (user_id);
alter table public.ep_uses enable row level security;
revoke all on public.ep_uses from anon, authenticated;
grant select, insert, delete on public.ep_uses to authenticated;
create policy ep_uses_select_own on public.ep_uses for select to authenticated using ((select auth.uid()) = user_id);
create policy ep_uses_insert_own on public.ep_uses for insert to authenticated with check ((select auth.uid()) = user_id);
create policy ep_uses_delete_own on public.ep_uses for delete to authenticated using ((select auth.uid()) = user_id);
create policy app_access_gate on public.ep_uses as restrictive for all to authenticated
  using (public.has_app_access('eventpdf')) with check (public.has_app_access('eventpdf'));

-- le verrou sur la fiche empêche deux appareils de dépasser le solde en même temps
create function public.ep_uses_guard() returns trigger language plpgsql set search_path to '' as $$
declare v public.ep_documents; v_used numeric;
begin
  select * into v from public.ep_documents where id = new.doc_id and user_id = new.user_id and deleted_at is null for update;
  if not found or v.benefit_kind is null then raise exception 'Le suivi de ce PDF n''est pas activé.'; end if;
  if v.benefit_kind = 'unit' and new.amount <> trunc(new.amount) then raise exception 'Indique un nombre entier.'; end if;
  select coalesce(sum(amount), 0) into v_used from public.ep_uses where doc_id = new.doc_id;
  if v_used + new.amount > v.benefit_initial then raise exception 'Le solde restant est insuffisant.'; end if;
  return new;
end $$;
create trigger ep_uses_guard before insert on public.ep_uses for each row execute function public.ep_uses_guard();

create function public.ep_documents_benefit_guard() returns trigger language plpgsql set search_path to '' as $$
declare v_used numeric;
begin
  if new.benefit_kind is distinct from old.benefit_kind or new.benefit_initial is distinct from old.benefit_initial then
    select sum(amount) into v_used from public.ep_uses where doc_id = new.id;
    if v_used is not null and new.benefit_kind is distinct from old.benefit_kind then
      raise exception 'Des déductions sont déjà enregistrées : annule-les avant de changer le suivi.';
    end if;
    if v_used > new.benefit_initial then raise exception 'Le solde initial ne peut pas être inférieur à ce qui est déjà utilisé.'; end if;
  end if;
  return new;
end $$;
create trigger ep_documents_benefit_guard before update on public.ep_documents for each row execute function public.ep_documents_benefit_guard();
revoke execute on function public.ep_uses_guard() from public, anon, authenticated;
revoke execute on function public.ep_documents_benefit_guard() from public, anon, authenticated;

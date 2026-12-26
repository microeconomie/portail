-- EventPDF : envoi automatique des PDF ajoutés vers les autres appareils (notifications push).
-- Ces deux tables ne sont lues et écrites que par la fonction eventpdf-push (service_role) :
-- RLS active, aucune policy, aucun droit pour anon et authenticated.

create table public.ep_push_subs (
  endpoint text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  updated_at timestamptz not null default now()
);
create index ep_push_subs_user on public.ep_push_subs (user_id);
alter table public.ep_push_subs enable row level security;
revoke all on public.ep_push_subs from anon, authenticated;
grant select, insert, update, delete on public.ep_push_subs to service_role;

-- Clés de signature des envois : créées par la fonction à son premier appel, jamais exposées
create table public.ep_push_keys (
  id boolean primary key default true check (id),
  public_key text not null,
  private_key text not null
);
alter table public.ep_push_keys enable row level security;
revoke all on public.ep_push_keys from anon, authenticated;
grant select, insert on public.ep_push_keys to service_role;

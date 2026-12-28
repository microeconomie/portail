-- Drop : date et heure (facultative) de l'événement, pour les billets. Heure locale telle qu'imprimée sur le billet.
alter table public.ep_documents add column event_on date, add column event_time time;
alter table public.ep_documents add constraint ep_documents_event_check check (
  (event_on is null or type = 'billet') and (event_time is null or event_on is not null) and (event_on is null or expires_on >= event_on));

-- Drop : adresse du lieu, pour les billets et les réservations (ouverte dans Google Maps depuis la vignette).
alter table public.ep_documents add column address text check (char_length(btrim(address)) between 1 and 160);

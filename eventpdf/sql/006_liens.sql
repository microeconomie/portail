-- EventPDF : une fiche contient soit un PDF, soit un simple lien (page web, lisible avec du réseau seulement).
alter table public.ep_documents add column link_url text
  check (link_url ~ '^https?://' and char_length(link_url) <= 2000);
alter table public.ep_documents alter column file_path drop not null;
alter table public.ep_documents alter column file_size drop not null;
alter table public.ep_documents add constraint ep_documents_file_or_link check (
  num_nonnulls(file_path, link_url) = 1 and (file_path is null) = (file_size is null));

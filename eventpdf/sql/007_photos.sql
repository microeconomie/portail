-- Drop (ex EventPDF) : photos en plus des PDF, converties en JPEG par l'app avant l'envoi.
update storage.buckets set allowed_mime_types = array['application/pdf','image/jpeg'] where id = 'eventpdf-files';

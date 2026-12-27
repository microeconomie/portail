// EventPDF : efface définitivement ce qui est dans la corbeille depuis plus de 30 jours (fichier puis fiche),
// et les fichiers restés sans fiche depuis plus de 24 heures.
// Appelée chaque nuit par pg_cron. Sans identification : l'appel n'accepte aucun paramètre et ne peut
// effacer que ce qui a déjà dépassé ces délais.
import { createClient } from "npm:@supabase/supabase-js@2";
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  try {
    const limit = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
    const { data, error } = await admin.from("ep_documents").select("id,file_path").lt("deleted_at", limit).limit(500);
    if (error) throw error;
    if (data.length) {
      const paths = data.map((d) => d.file_path).filter(Boolean); // une fiche « lien » n'a pas de fichier
      if (paths.length) {
        const f = await admin.storage.from("eventpdf-files").remove(paths);
        if (f.error) throw f.error; // les fiches restent : nouvel essai la nuit suivante
      }
      const r = await admin.from("ep_documents").delete().in("id", data.map((d) => d.id)).lt("deleted_at", limit);
      if (r.error) throw r.error;
    }
    const o = await admin.rpc("ep_orphan_files");
    if (o.error) throw o.error;
    if (o.data.length) {
      const f = await admin.storage.from("eventpdf-files").remove(o.data.map((x: { name: string }) => x.name));
      if (f.error) throw f.error;
    }
    console.log("purge", data.length, "sans fiche", o.data.length);
    return new Response("ok");
  } catch (e) {
    console.error(e);
    return new Response("erreur", { status: 500 });
  }
});

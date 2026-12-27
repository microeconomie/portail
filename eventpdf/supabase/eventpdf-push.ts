// EventPDF : prévient les autres appareils du compte qu'un PDF ou un lien vient d'être ajouté ou remplacé.
// Le message push (chiffré de bout en bout) contient la fiche et un lien temporaire : l'appareil
// télécharge le PDF en arrière-plan sans avoir besoin d'être connecté.
// Actions : key, subscribe, unsubscribe, test, notify. Déployée sans verify_jwt : l'identité est vérifiée ici.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const URL_SB = Deno.env.get("SUPABASE_URL")!;
const admin = createClient(URL_SB, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const KEEP = 3 * 24 * 3600; // téléphone éteint ou sans réseau : message et lien valables 3 jours
const CORS = {
  "Access-Control-Allow-Origin": "https://microeconomie.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });
// seuls les vrais services push sont contactés
const HOSTS = [/\.push\.apple\.com$/, /^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];
const goodEndpoint = (e: unknown) => {
  try { const u = new URL(String(e)); return u.protocol === "https:" && String(e).length < 2000 && HOSTS.some((h) => h.test(u.hostname)); } catch { return false; }
};

async function keys() {
  const read = () => admin.from("ep_push_keys").select("public_key,private_key").maybeSingle();
  let r = await read();
  if (r.error) throw r.error;
  if (!r.data) {
    const k = webpush.generateVAPIDKeys();
    await admin.from("ep_push_keys").insert({ public_key: k.publicKey, private_key: k.privateKey }); // déjà créée entre-temps : on relit
    r = await read();
    if (r.error || !r.data) throw r.error ?? new Error("Clés indisponibles");
  }
  return r.data;
}

type Sub = { endpoint: string; p256dh: string; auth: string };
async function send(subs: Sub[], payload: unknown, topic?: string) {
  const k = await keys();
  let sent = 0;
  const statuses: number[] = [];
  await Promise.all(subs.map(async (s) => {
    try {
      const d = webpush.generateRequestDetails({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), {
        vapidDetails: { subject: "https://microeconomie.github.io", publicKey: k.public_key, privateKey: k.private_key },
        TTL: KEEP, urgency: "high", ...(topic ? { topic } : {}),
      });
      const h = { ...d.headers } as Record<string, string>;
      delete h["Content-Length"];
      const r = await fetch(d.endpoint, { method: "POST", headers: h, body: d.body as unknown as BodyInit, signal: AbortSignal.timeout(8000) });
      statuses.push(r.status);
      if (r.ok) sent++;
      else {
        console.error("push", r.status, new URL(s.endpoint).hostname, await r.text());
        if (r.status === 404 || r.status === 410) await admin.from("ep_push_subs").delete().eq("endpoint", s.endpoint); // appareil désinstallé
      }
    } catch (e) { statuses.push(0); console.error("push", e); }
  }));
  return { sent, statuses };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "Méthode refusée" }, 405);
  try {
    const authz = req.headers.get("Authorization") ?? "";
    const { data: u } = await admin.auth.getUser(authz.replace(/^Bearer /, ""));
    if (!u?.user) return json({ error: "Connexion requise" }, 401);
    const uid = u.user.id;
    // client au nom de l'utilisateur : les règles d'accès (RLS) s'appliquent
    const me = createClient(URL_SB, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false }, global: { headers: { Authorization: authz } } });
    const { data: ok } = await me.rpc("has_app_access", { p_app: "eventpdf" });
    if (ok !== true) return json({ error: "Accès refusé" }, 403);

    const b = await req.json();
    if (b.action === "key") return json({ key: (await keys()).public_key });

    if (b.action === "subscribe") {
      const s = b.sub;
      if (!goodEndpoint(s?.endpoint) || !/^[\w-]{80,100}={0,2}$/.test(s?.keys?.p256dh ?? "") || !/^[\w-]{20,30}={0,2}$/.test(s?.keys?.auth ?? "")) return json({ error: "Abonnement invalide" }, 400);
      const { error } = await admin.from("ep_push_subs").upsert({ endpoint: s.endpoint, user_id: uid, p256dh: s.keys.p256dh, auth: s.keys.auth, updated_at: new Date().toISOString() });
      if (error) throw error;
      return json({ ok: true });
    }
    if (b.action === "unsubscribe") {
      await admin.from("ep_push_subs").delete().eq("endpoint", String(b.endpoint)).eq("user_id", uid);
      return json({ ok: true });
    }

    const { data: subs, error: es } = await admin.from("ep_push_subs").select("endpoint,p256dh,auth").eq("user_id", uid);
    if (es) throw es;
    if (b.action === "test") return json(await send(subs.filter((s) => s.endpoint === b.endpoint), { t: "test" }));
    if (b.action === "notify") {
      const others = subs.filter((s) => s.endpoint !== b.endpoint);
      if (!others.length) return json({ sent: 0, statuses: [] });
      const { data: row, error } = await me.from("ep_documents").select("id,slot,name,type,expires_on,file_path,file_size,link_url,created_at,benefit_kind,benefit_unit,benefit_initial,ep_uses(amount)").eq("id", b.id).maybeSingle();
      if (error) throw error;
      if (!row) return json({ error: "PDF introuvable" }, 404);
      // message limité à 4 Ko : le total utilisé, pas l'historique ; un lien très long arrivera à la synchro
      const { ep_uses, ...rest } = row;
      const doc = { ...rest, used: ep_uses.reduce((t: number, u: { amount: number }) => t + Number(u.amount), 0) };
      let url = null;
      if (doc.file_path) {
        const { data: l, error: el } = await me.storage.from("eventpdf-files").createSignedUrl(doc.file_path, KEEP);
        if (el) throw el;
        url = l.signedUrl;
      }
      return json(await send(others, { t: "doc", uid, doc, url }, doc.id.replaceAll("-", "")));
    }
    return json({ error: "Action inconnue" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: "Erreur du serveur" }, 500);
  }
});

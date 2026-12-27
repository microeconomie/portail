// EventPDF : regarde ce qu'il y a derrière un lien collé dans l'app (un navigateur n'a pas le droit de lire d'autres sites).
// Si c'est un PDF, il est renvoyé tel quel et l'app l'enregistre comme un fichier choisi à la main ; sinon, le titre de la page.
// Déployée sans verify_jwt : l'identité et l'accès à EventPDF sont vérifiés ici.
import { createClient } from "npm:@supabase/supabase-js@2";

const MAX = 10485760;
const CORS = {
  "Access-Control-Allow-Origin": "https://microeconomie.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Expose-Headers": "x-file-name",
};
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// jamais d'adresse interne : seulement des sites publics
function privateIp(ip: string) {
  if (ip.includes(":")) return !/^[23]/.test(ip); // IPv6 : seules les adresses publiques commencent par 2 ou 3
  const [a, b] = ip.split(".").map(Number);
  return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b < 32) || (a === 192 && (b === 168 || b === 0)) || (a === 198 && (b === 18 || b === 19));
}
async function check(u: URL) {
  const h = u.hostname.toLowerCase().replace(/\.$/, "");
  if (!/^https?:$/.test(u.protocol) || u.username || u.password || (u.port && !["80", "443"].includes(u.port))) throw new Error("refus");
  if (h.startsWith("[") || /^[\d.]+$/.test(h) || !h.includes(".") || /\.(local|internal|localhost|lan|home|arpa)$/.test(h)) throw new Error("refus");
  for (const t of ["A", "AAAA"] as const) {
    let ips: string[] = [];
    try { ips = await Deno.resolveDns(h, t); } catch { /* pas d'adresse de ce type, ou résolution indisponible */ }
    if (ips.some(privateIp)) throw new Error("refus");
  }
}
async function get(start: string) {
  let u = new URL(start);
  for (let i = 0; i < 6; i++) {
    await check(u);
    const r = await fetch(u, { redirect: "manual", signal: AbortSignal.timeout(20000), headers: { "User-Agent": "Mozilla/5.0 (compatible; EventPDF/1.0)", "Accept": "application/pdf,text/html;q=0.9,*/*;q=0.8", "Accept-Language": "fr,en;q=0.7" } });
    const to = r.status >= 300 && r.status < 400 && r.headers.get("location");
    if (!to) return { r, u };
    await r.body?.cancel();
    u = new URL(to, u);
  }
  throw new Error("trop de redirections");
}
// liens de partage courants : l'adresse de téléchargement direct
function direct(url: string) {
  const u = new URL(url), g = u.hostname === "drive.google.com" && u.pathname.match(/^\/file\/d\/([\w-]+)/);
  if (g) return `https://drive.google.com/uc?export=download&id=${g[1]}`;
  if (/(^|\.)dropbox\.com$/.test(u.hostname)) { u.searchParams.set("dl", "1"); return u.href; }
  return url;
}
function fileName(r: Response, u: URL) {
  const cd = r.headers.get("content-disposition") ?? "";
  let n = cd.match(/filename\*=(?:UTF-8|utf-8)''([^;]+)/)?.[1] ?? cd.match(/filename="?([^";]+)/)?.[1] ?? u.pathname.split("/").pop() ?? "";
  try { n = decodeURIComponent(n); } catch { /* nom gardé tel quel */ }
  return n.trim().slice(0, 120) || "document.pdf";
}
const decode = (s: string) => s.replace(/&#(\d+);/g, (_, n) => { try { return String.fromCodePoint(+n); } catch { return ""; } })
  .replace(/&#x([\da-f]+);/gi, (_, n) => { try { return String.fromCodePoint(parseInt(n, 16)); } catch { return ""; } })
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");

async function look(url: string) {
  const { r, u } = await get(url);
  if (!r.ok || !r.body) { await r.body?.cancel(); return json({ kind: "unreachable" }); }
  const rd = r.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0, pdf: boolean | null = null;
  const join = () => { const b = new Uint8Array(size); let o = 0; for (const p of parts) { b.set(p, o); o += p.length; } return b; };
  while (true) {
    const { done, value } = await rd.read();
    if (value) { parts.push(value); size += value.length; }
    // on se fie au contenu, pas à ce que le site annonce
    if (pdf === null && (size >= 1024 || done)) pdf = new TextDecoder("latin1").decode(join().slice(0, 1024)).includes("%PDF-");
    if (done) break;
    if (pdf && size > MAX) { await rd.cancel(); return json({ kind: "big" }); }
    if (pdf === false && size > 200000) { await rd.cancel(); break; }
  }
  if (pdf) return size > MAX ? json({ kind: "big" }) : new Response(join(), { headers: { ...CORS, "Content-Type": "application/pdf", "X-File-Name": encodeURIComponent(fileName(r, u)) } });
  const html = /html/i.test(r.headers.get("content-type") ?? "") ? new TextDecoder().decode(join()) : "";
  const title = decode(html.match(/<title[^>]*>([^<]*)</i)?.[1] ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
  return json({ kind: "page", title });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "Méthode refusée" }, 405);
  try {
    const authz = req.headers.get("Authorization") ?? "";
    const me = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false }, global: { headers: { Authorization: authz } } });
    const { data: u } = await me.auth.getUser(authz.replace(/^Bearer /, ""));
    if (!u?.user) return json({ error: "Connexion requise" }, 401);
    const { data: ok } = await me.rpc("has_app_access", { p_app: "eventpdf" });
    if (ok !== true) return json({ error: "Accès refusé" }, 403);
    const { url } = await req.json();
    if (typeof url !== "string" || url.length > 2000 || !/^https?:\/\//i.test(url)) return json({ error: "Lien invalide" }, 400);
    try { return await look(direct(url)); }
    catch (e) { console.log("lien", String(e).slice(0, 200)); return json({ kind: "unreachable" }); }
  } catch (e) {
    console.error(e);
    return json({ error: "Erreur du serveur" }, 500);
  }
});

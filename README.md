# Portail

Page d'accueil de mes apps : https://microeconomie.github.io/portail/

- Connexion unique avec le compte Supabase du projet `aimeri-unique`. Toutes les apps sont servies sous
  `microeconomie.github.io` et gardent la clé de session par défaut de supabase-js, donc une connexion ici
  vaut pour Sport Track, Aimeri Todo et Ideel like (et une déconnexion aussi).
- `apps.js` liste les apps : seulement celles qui sont sous login. Une page publique n'y figure pas.
- Accès par app : Aimeri Todo (`open:true`) est ouverte à tout compte connecté. Les autres apps sont
  réservées aux comptes listés dans la table Supabase `public.app_access` (user_id, app). Le verrou est
  en base (policies restrictives `app_access_gate` sur les tables de Sport Track, Ideel like et Talks,
  plus le bucket `ideel-images`) ; le portail masque en plus les tuiles non autorisées.
  Donner l'accès à quelqu'un : `insert into public.app_access (user_id, app) select id, 'sport-track'
  from auth.users where email = '...';`
  Badges : `GitHub` (servie par GitHub Pages), `Supabase` (connexion et données dans aimeri-unique).
- Le dépôt est public (GitHub Pages gratuit) : il ne contient que du code, aucune donnée. Les données
  restent dans Supabase, protégées par RLS.

## Talks (`talks/`)

Le baromètre de best-notif, réservé au compte du portail. Les veilles du dépôt best-notif (privé)
envoient la base dans Supabase (`bn_base`, via `bn_push` et le secret `BN_TOKEN`) et y lisent les
thématiques posées à la main depuis cette page (`bn_themes`). Schéma : `sql/001_portail.sql` du dépôt
best-notif.

# Portail

Page d'accueil de mes apps : https://microeconomie.github.io/portail/

- Connexion unique avec le compte Supabase du projet `aimeri-unique`. Toutes les apps sont servies sous
  `microeconomie.github.io` et gardent la clé de session par défaut de supabase-js, donc une connexion ici
  vaut pour Sport Track, Aimeri Todo et Ideel like (et une déconnexion aussi).
- `apps.js` liste les apps : seulement celles qui sont sous login. Une page publique n'y figure pas.
- Accès par app : chaque app n'est visible et utilisable que par les comptes listés dans la table Supabase
  `public.app_access` (user_id, app). Le verrou est en base (policies restrictives `app_access_gate` sur les
  tables de chaque app et les buckets de fichiers) ; le portail masque en plus les tuiles non autorisées.
- Admin : la ligne `app = 'admin'` (compte aim976.charon@gmail.com) affiche une roue crantée en haut à droite
  des tuiles marquées `managed` : liste des utilisateurs, retrait d'accès, invitations en attente, et bouton
  « Ajouter » qui copie un lien `…/portail/?invite=<jeton>`. Le lien sert à une seule personne, 14 jours :
  elle crée son compte (ou se connecte) et n'obtient que l'accès à cette app. Fonctions SQL : `admin_*`,
  `invite_app`, `redeem_invite` (table `app_invites`, seule l'empreinte du jeton est stockée).
- Dans la roue crantée : dernière connexion (mot de passe saisi) et dernière activité (sessions Supabase),
  « Suspendre » (accès coupé, données gardées : colonne `suspended_at`), « Retirer » (fichiers, données
  de l'app et accès supprimés : `admin_user_files` puis `admin_remove_user`), ajout direct d'un compte
  existant (`admin_candidates`, `admin_grant_access`) et invitations nominatives (`label`).
- Le dépôt est public (GitHub Pages gratuit) : il ne contient que du code, aucune donnée. Les données
  restent dans Supabase, protégées par RLS.

## Talks (`talks/`)

Le baromètre de best-notif, réservé au compte du portail. Les veilles du dépôt best-notif (privé)
envoient la base dans Supabase (`bn_base`, via `bn_push` et le secret `BN_TOKEN`) et y lisent les
thématiques posées à la main depuis cette page (`bn_themes`). Schéma : `sql/001_portail.sql` du dépôt
best-notif.

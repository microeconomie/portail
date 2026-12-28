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

## Drop (`eventpdf/`)

S'appelait EventPDF. L'adresse, le dossier, les tables et les noms internes n'ont pas changé, pour que les apps déjà
installées et leurs copies locales continuent de fonctionner.

30 PDF temporaires au plus par compte, dans une grille qui défile (billets, preuves de réservation, cartes cadeaux, avoirs), filtrables par catégorie et lisibles sans réseau :
https://microeconomie.github.io/portail/eventpdf/

- **Hors connexion** : `sw.js` met toute l'app en cache, `store.js` garde les PDF dans IndexedDB. L'app affiche
  d'abord les copies de l'appareil, puis synchronise. Ni l'absence de réseau ni une session expirée ne doivent
  empêcher d'ouvrir un PDF. Aucune ressource externe (polices et bibliothèques dans `vendor/`).
- **iPhone** : l'installer depuis Safari (« Sur l'écran d'accueil »). Son stockage est distinct de celui de
  Safari et du Portail : s'y connecter une fois, avec du réseau, depuis l'icône Drop.
- **À chaque modification d'un fichier de `eventpdf/`** : augmenter `VERSION` dans `sw.js`, et ajouter tout nouveau
  fichier à sa liste `FILES`. Une app déjà ouverte se recharge seule quand on y revient.
- **Déconnexion** : efface les copies de l'appareil. Dans un navigateur, se déconnecter du Portail aussi ;
  dans l'app installée, les PDF restent lisibles et une reconnexion est proposée.
- **Base** : table `ep_documents` (`slot` de 1 à 30, unique par compte, d'où la limite de 30) et bucket privé
  `eventpdf-files` (PDF, 10 Mo, un dossier par compte). Schéma : `eventpdf/sql/`, fichiers numérotés à appliquer dans l'ordre.
- **Copie automatique** : après un ajout ou un remplacement, l'app appelle la fonction Supabase `eventpdf-push`
  (source : `eventpdf/supabase/eventpdf-push.ts`, déployée avec `verify_jwt` désactivé, identité vérifiée dans le code). Elle
  envoie un message push aux autres appareils abonnés ; `sw.js` télécharge le PDF app fermée, puis affiche une
  notification (obligatoire sur iOS). Tables `ep_push_subs` et `ep_push_keys` : `eventpdf/sql/002_push.sql`.
  Une restauration déclenche aussi l'envoi. Une suppression ou un changement de nom ou de date ne déclenche pas d'envoi : synchro à l'ouverture.
- **Photos** : converties en JPEG dans l'app (3000 px au plus, sans position GPS ni autres données cachées), puis
  traitées comme les PDF. Reconnues à leurs premiers octets (`Pdf.isImg`).
- **Date lue à l'import** (`eventpdf/lecture.js`) : texte du PDF, ou OCR (tesseract.js 7, français, dans `vendor/ocr/`) pour
  les photos et les PDF scannés. Tout se passe sur l'appareil, rien n'est envoyé. Pour un billet, une date accolée à une heure est
  l'événement (`event_on`, `event_time`) et l'expiration suit de 24 h. Billets et réservations expirent le
  lendemain de la date lue, cartes cadeaux et avoirs le jour même. La date reste modifiable.
- **Adresse** (`address`, billets et réservations) : lue par `devine.js` (rue, code postal et ville ; les adresses du
  vendeur, de l'acheteur et des mentions légales sont écartées), ouverte dans Google Maps depuis la vignette. Sur ces
  deux types, l'expiration n'est visible que dans la fiche.
- **Nom, type et montant devinés** (`eventpdf/devine.js`) : règles sur les mots et la taille des lettres, sans IA ni service
  extérieur. Pour l'améliorer : `HINTS` (type), `BRANDS` (enseignes), `SELLER`, `NOISE` et `FIELD` (lignes à ignorer).
- **Liens** : une fiche contient un PDF ou un lien (`link_url`). La fonction `eventpdf-link` regarde derrière le lien
  collé : si c'est un PDF, l'app le copie comme un fichier normal ; sinon seul le lien est gardé (réseau nécessaire).
- **Pastille de chaque fiche** : coche verte si elle s'ouvre sans réseau, triangle orange sinon.
- **Gestion de l'avantage** (cartes cadeaux et avoirs) : solde initial en euros ou en unités au nom libre
  (`benefit_*` dans `ep_documents`), une ligne par déduction dans `ep_uses`. Le solde se lit sans réseau, les
  déductions en demandent. La base refuse tout dépassement. Calculs et textes : `eventpdf/avantage.js`.
- **Ajouter une catégorie** : `TYPES` dans `app.js`, une couleur dans `style.css`, la contrainte `ep_documents_type_check`,
  et `types` dans `avantage.js` si elle a un solde.
- Un PDF expiré est grisé mais jamais supprimé automatiquement.
- **Corbeille** : supprimer remplit `deleted_at` et libère la place (`slot` vide). Restaurable 30 jours, puis
  effacé (fichier et fiche) par la fonction `eventpdf-purge`, appelée chaque nuit par pg_cron
  (`eventpdf/sql/003_corbeille.sql`, source `eventpdf/supabase/eventpdf-purge.ts`, `verify_jwt` désactivé).
  Elle efface aussi les fichiers restés sans fiche depuis plus de 24 heures.
- `vendor/` : pdf.js 4.10.38 (version « legacy »), supabase-js 2, polices Instrument Sans et Bricolage Grotesque.

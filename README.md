# Portail

Page d'accueil de mes apps : https://microeconomie.github.io/portail/

- Connexion unique avec le compte Supabase du projet `aimeri-unique`. Toutes les apps sont servies sous
  `microeconomie.github.io` et gardent la clé de session par défaut de supabase-js, donc une connexion ici
  vaut pour Sport Track, Aimeri Todo et Ideel like (et une déconnexion aussi).
- `apps.js` liste les apps : seulement celles qui sont sous login. Une page publique n'y figure pas.
  Badges : `GitHub` (servie par GitHub Pages), `Supabase` (connexion et données dans aimeri-unique).
- Le dépôt est public (GitHub Pages gratuit) : il ne contient que du code, aucune donnée. Les données
  restent dans Supabase, protégées par RLS.

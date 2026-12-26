/* Liste des apps du portail : toutes mes apps actives sous login.
   Une page publique (sans login) n'y figure pas. github : code et page servis par GitHub Pages ;
   supabase : connexion et données dans le projet aimeri-unique (même compte pour toutes).
   Chaque app ne s'affiche qu'aux comptes listés dans la table Supabase public.app_access
   (verrou réel côté base, pas seulement l'affichage).
   managed : accès géré depuis la roue crantée (admin seulement) et ouvrable par lien d'invitation. */
window.PORTAIL_APPS=[
  {id:'sport-track',name:'Sport Track',desc:'Mes séances de sport, semaine par semaine',url:'/sport-track/',icon:'fitness_center',color:'#2F6FD6',github:true,supabase:true,managed:true},
  {id:'aimeri-todo',name:'Aimeri Todo',desc:'Mes tâches en post-it',url:'/aimeri-todo/',icon:'sticky_note_2',color:'#D9822B',github:true,supabase:true,managed:true},
  {id:'ideel-like',name:'Ideel like',desc:'Abonnements et budgets',url:'/ideel-like/',icon:'account_balance_wallet',color:'#1F8F6A',github:true,supabase:true,managed:true},
  {id:'talks',name:'Talks',desc:'Baromètre des talks parisiens',url:'/portail/talks/',icon:'mic',color:'#C2416B',github:true,supabase:true,managed:true},
  {id:'eventpdf',name:'EventPDF',desc:'Mes billets et cartes cadeaux, même sans réseau',url:'/portail/eventpdf/',icon:'confirmation_number',color:'#0E8A9A',github:true,supabase:true,managed:true},
  {id:'guide-sales',name:'Guide sales closed won',desc:'Guide protégé par son propre mot de passe',url:'/guide-sales-closed-won/',icon:'menu_book',color:'#7A5AC8',github:true,supabase:false}
];
window.PORTAIL_SUPABASE={url:'https://rwsfkihoudtfobeiumrx.supabase.co',anonKey:'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJ3c2ZraWhvdWR0Zm9iZWl1bXJ4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY3OTM2NzQsImV4cCI6MjA5MjM2OTY3NH0._psSFL4bQI8nIoWxb1D9Qpfj3eVq56yV-Z3xUB6s9B4'};

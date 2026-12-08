# PLOM

Éditeur collaboratif pour donner forme aux idées. Cette première version couvre l’authentification et la gestion des documents.

## Démarrage

```bash
npm install
npx supabase start
```

Copiez l’URL de l’API et la clé publiable (ou la clé anon locale) dans `.env.local` :

```bash
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_PUBLISHABLE_KEY=...
```

Puis :

```bash
npm run dev
```

## Vérifications

```bash
npm test
npm run typecheck
```

# Idealy Studio

> Un studio de création logicielle assisté par IA : décrivez une idée, structurez une mission, suivez le travail et examinez les fichiers et l’application produite.

**Application :** https://idealy-ai.vercel.app/welcome  
**Documentation :** https://idealy-ai.vercel.app/docs

> **État bêta :** l’accès d’évaluation ne nécessite aucun paiement. Les tarifs affichés présentent les offres envisagées ; ils ne signifient pas que la facturation est ouverte.

## Ce qu’est Idealy

Idealy associe un workspace interactif à une orchestration de missions par agents spécialisés. Le workspace réunit la conversation, l’arborescence des fichiers, l’aperçu de l’application, le visualiseur de code et la console d’exécution.

Le produit est organisé autour de quatre **Voies**. Elles définissent une priorité de travail, pas quatre produits distincts :

| Voie | Priorité | Libellé de la ressource |
|---|---|---|
| Ninja | Vitesse et itérations ciblées | Chakra |
| Mage | Exploration créative et prototypage | Mana |
| Hunter | Analyse et comparaison des options | Nen |
| Pro | Robustesse, sécurité et maintenabilité | Énergie |

Les capacités du produit restent les mêmes quelle que soit la Voie. Les priorités sont descriptives ; Idealy ne présente pas de pourcentages non mesurés comme des scores objectifs.

## Parcours d’une mission

1. Décrire le résultat attendu, les utilisateurs, les fonctions et les contraintes.
2. Examiner le plan proposé lorsqu’un parcours de planification est disponible.
3. Suivre les étapes, les agents et les opérations réellement exécutées.
4. Examiner les fichiers, le code, l’aperçu et les sorties du runtime.
5. Vérifier le résultat avant de connecter un dépôt ou de publier sur un service externe.

Les avatars et indicateurs de démonstration expliquent les responsabilités. Ils ne constituent pas, à eux seuls, une preuve d’exécution multi-agent. Une mission de production doit reposer sur un état persistant, des étapes traçables, des autorisations par opération et des validations.

## Power et bêta

Power est l’unité de ressources suivie par le serveur. Chakra, Mana, Nen et Énergie sont des libellés de présentation liés à la Voie active ; ils ne représentent pas des monnaies indépendantes.

| Offre affichée | Tarif indicatif | Allocation mensuelle prévue | Plafond du portefeuille |
|---|---:|---:|---:|
| Découverte (Free) | $0 | 200 Power Points | 250 |
| Pro | $19 / mois | 2 500 Power Points | 3 500 |
| Business / Team | $49 / mois | 4 000 Power Points | 7 000 |
| Enterprise | Sur devis | Sur devis | Sur devis |

Pendant la bêta, aucun paiement n’est demandé. Les tarifs sont indicatifs et la facturation n’est pas considérée comme ouverte tant que les modalités définitives ne sont pas communiquées et activées. La consommation Power dépend de l’action et du travail demandé ; les allocations ne sont pas une promesse de coût fixe par mission.

## Architecture technique

- **Application web :** Next.js 16 App Router, React 19, Tailwind CSS v4, Framer Motion et Radix UI.
- **Workspace de création :** application Sidealy intégrée, React, Vite, aperçu et gestion des fichiers.
- **IA et orchestration :** AI SDK et Supabase Edge Functions, notamment `process-ai-request` et `orchestrate-mission`.
- **Données et identité :** Supabase, PostgreSQL 17, Row Level Security et pont d’identité Firebase côté serveur.
- **Connecteurs :** intégrations OAuth GitHub et Vercel, selon les permissions et la configuration disponibles.
- **Ressources :** Power System V2 et journal d’événements des fichiers de mission.

Les clés privilégiées et secrets fournisseurs doivent rester côté serveur. Les opérations externes doivent respecter les permissions de l’utilisateur et les contrôles d’autorisation prévus par l’application.

## Développement et vérifications

Prérequis : Node.js compatible avec le projet et pnpm 10.

```bash
pnpm install
pnpm dev
pnpm typecheck
pnpm check
pnpm build
```

Quelques tests contractuels du backend :

```bash
node scripts/test-intent-routing.mjs
node scripts/test-mission-squad-contract.mjs
node scripts/test-power-system-v2.mjs
```

Les autres scripts de test sont listés dans `package.json`. Un test de contrat ne remplace pas un essai réel avec un compte connecté, des permissions de navigateur, des identifiants fournisseurs ou un compte Vercel.

## Sécurité et transparence

- RLS est activée sur les tables métier exposées ; les politiques d’accès dépendent du rôle et du parcours concerné.
- Les clés de service et secrets ne doivent jamais être inclus dans le bundle navigateur ou le dépôt.
- Les opérations sensibles doivent être idempotentes lorsque le contrat correspondant le prévoit.
- Une fonctionnalité simulée, en démonstration ou en attente de configuration doit être distinguée d’une opération réellement exécutée et vérifiée.


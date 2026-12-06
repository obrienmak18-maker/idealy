# Guide de personnalisation des agents Idealy (`prompts/agents/`)

Chaque fiche Markdown dans `prompts/agents/` contrôle directement la personnalité, la cadence de parole, les seuils d'escalade et les règles d'exécution de l'agent correspondant (et [idealy-core-behavior.md](../rules/idealy-core-behavior.md) porte les règles communes).

## Arborescence
- `_universal/alvin.md` : Messager & Dispatcher Universel
- `ninja/` : `minato.md`, `naruto.md`, `sasuke.md`, `sakura.md`, `shikamaru.md`
- `mage/` : `erza.md`, `natsu.md`, `lucie.md`, `luxus.md`, `mirajane.md`
- `hunter/` : `netero.md`, `gon.md`, `leolio.md`, `kurapika.md`, `killua.md`
- `professional/` : `daniel.md`, `kevin.md`, `leslie.md`, `bill.md`, `maya.md`

## Appliquer vos modifications
Après avoir modifié n'importe quelle fiche `.md`, exécutez :
```bash
node scripts/sync-agent-personas.mjs
```
Cette commande régénère automatiquement :
- `lib/idealy/agent-personas.generated.ts` (Next.js / API Chat / Planification)
- `supabase/functions/_shared/agentPersonas.generated.ts` (Edge Functions `process-ai-request` et `orchestrate-mission`)

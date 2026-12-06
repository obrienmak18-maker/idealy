# Noël — décoration saisonnière

Ce dossier contient le décor saisonnier de Sidealy.

- \`ChristmasOverlay.tsx\` : composant et préférence utilisateur.
- \`christmas.css\` : animations et styles isolés.

Pour retirer Noël après les fêtes, supprimer ce dossier et retirer l'import ainsi que le rendu de \`ChristmasOverlay\` dans \`sidealy/src/App.tsx\`. Aucun autre composant ne dépend de ce décor.

La préférence est mémorisée localement sous la clé \`idealy:christmas-effects\`. L'overlay ne bloque pas les clics de l'application.

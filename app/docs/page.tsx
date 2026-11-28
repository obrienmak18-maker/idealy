import { ProfessionalPage } from "@/components/site/professional-page";
import type { Metadata } from "next";

export const metadata: Metadata = {
  alternates: { canonical: "/docs" },
  description:
    "Guide pratique pour créer une mission, comprendre les Voies, suivre le workspace Idealy et connecter des services.",
  title: "Documentation",
};

const sections = [
  {
    title: "1 · Préparer et démarrer une mission",
    body:
      "Décrivez le résultat que vous cherchez à obtenir : objectif, utilisateurs concernés, écrans ou fonctions attendus, technologie souhaitée et contraintes importantes. Lorsque le parcours présente un plan de mission, relisez sa portée et ses étapes avant de valider la suite. Une demande précise aide l’équipe à éviter les suppositions.",
  },
  {
    title: "2 · Suivre le travail dans le workspace",
    body:
      "Le workspace réunit la conversation, les fichiers du projet, l’aperçu de l’application, le visualiseur de code et la console d’exécution. Utilisez la conversation pour préciser le résultat, la liste de fichiers pour retrouver les éléments produits, l’aperçu pour examiner l’interface et la console pour comprendre les sorties ou erreurs du runtime lorsqu’il est disponible. Un aperçu local n’est pas, à lui seul, un déploiement public.",
  },
  {
    title: "3 · Choisir une Voie",
    body:
      "Les quatre Voies expriment une priorité de travail : Ninja privilégie la vitesse et les itérations ciblées ; Mage l’exploration créative et le prototypage ; Hunter l’analyse technique et la comparaison des options ; Pro la robustesse, la sécurité et la maintenabilité. Les capacités du produit ne changent pas selon la Voie. Ces descriptions sont des orientations, pas des scores de performance mesurés.",
  },
  {
    title: "4 · Comprendre les agents et leurs responsabilités",
    body:
      "Alvin reçoit la demande et la transmet à l’équipe correspondant à la Voie active. Selon la mission, les responsabilités couvrent notamment l’architecture, la construction, le design, la qualité, la sécurité, la performance et la validation. Les personnages et animations de démonstration illustrent ces rôles ; ils ne prouvent pas qu’une exécution multi-agent a eu lieu. Une exécution de production doit être associée à une mission persistante, des étapes traçables, des autorisations par opération et des validations.",
  },
  {
    title: "5 · Comprendre Power",
    body:
      "Power est l’unité de ressources utilisée pour suivre les opérations. Chakra (Ninja), Mana (Mage), Nen (Hunter) et Énergie (Pro) sont les libellés associés à la Voie choisie, et non quatre monnaies indépendantes. Le solde et les opérations doivent refléter l’état enregistré par le serveur. La consommation dépend de l’action et du travail demandé ; ne considérez pas un montant affiché comme un prix fixe pour toute mission.",
  },
  {
    title: "6 · Connecter GitHub et Vercel",
    body:
      "Ouvrez Plugins & connecteurs, choisissez le service voulu puis suivez son parcours d’autorisation. Vous ne donnez accès qu’au compte et aux ressources que vous acceptez de connecter. Les projets, dépôts et actions disponibles dépendent des autorisations OAuth et de la configuration serveur. Avant une action d’écriture ou une publication, vérifiez le compte, le projet et la destination proposés ; une connexion affichée ne remplace pas la vérification du résultat.",
  },
  {
    title: "7 · Utiliser la voix Gemini Live",
    body:
      "Le mode vocal Live nécessite une session Idealy authentifiée, une configuration Gemini active côté serveur, une page sécurisée en HTTPS et un navigateur qui prend en charge l’accès au microphone. Autorisez le microphone lorsque le navigateur le demande. Si l’accès est refusé, si le navigateur ne prend pas en charge l’audio temps réel ou si le service n’est pas configuré, la session ne peut pas démarrer normalement.",
  },
  {
    title: "8 · Comprendre les connexions et les états d’erreur",
    body:
      "Un connecteur peut nécessiter une connexion de compte, des permissions supplémentaires ou une configuration serveur. Un fournisseur IA peut aussi être indisponible, atteindre une limite d’utilisation ou refuser une requête. Dans ces cas, distinguez une opération en cours, une opération échouée et une fonctionnalité non configurée. Ne traitez pas un aperçu, une animation ou un message de confirmation comme la preuve d’une opération terminée.",
  },
  {
    title: "9 · Bêta et paiements",
    body:
      "Pendant la bêta, aucun paiement n’est demandé pour découvrir Idealy. Les tarifs présentés sur le site décrivent les offres envisagées et ne signifient pas que les abonnements ou le paiement sont ouverts. Les modalités définitives doivent être communiquées avant l’activation de la facturation.",
  },
];

export default function DocumentationPage() {
  return (
    <ProfessionalPage
      eyebrow="Documentation"
      title="Créer, suivre et vérifier un projet dans Idealy."
      intro="Ce guide explique les parcours du workspace et les limites importantes. Les fonctionnalités qui nécessitent un compte connecté ou une configuration externe ne sont pas présentées comme disponibles tant que ces prérequis ne sont pas remplis."
      sections={sections}
    />
  );
}

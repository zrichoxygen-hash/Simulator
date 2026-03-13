# Dossier de conception

Ce dossier contiendra tous les documents, maquettes et spécifications relatifs à la conception de l'application "Simulateur d'exercices".

> Ajoutez ici les fichiers de conception et de spécification. Vous pouvez modifier ou remplacer ce README lorsque vous avez de nouveaux éléments.

## Interface utilisateur de référence

L'écran principal ressemble à l'interface ci-dessous : (dessin ou capture d'écran placeholder)

- Aire de chat avec bulles de conversation
- Barre latérale affichant un cercle de progression, le tableau d'évaluation
  et des boutons "Project Brief" / "Log Out"
- Zone de saisie en bas pour envoyer des messages

Les composants de base à créer :

1. `ChatArea` (contient `MessageBubble` et `InputBox`)
2. `Sidebar` (affiche `ProgressRing` et `EvaluationDashboard`)
3. `ProgressRing` (SVG cercle de progression)
4. `EvaluationDashboard` (statistiques furtives)

Le design peut évoluer; n'hésitez pas à ajuster le style.

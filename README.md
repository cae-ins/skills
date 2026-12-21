# Skills

Bibliothèque de skills pour agents de code (Claude Code, Codex). Un skill est un dossier d'instructions que l'agent lit avant de travailler. Ce repository retrace l'ensemble des skills build par l'unité Innovation de l'ANSTAT. Ces skills sont au préalable conçus pour accélérer des étapes spécifiques de la production statistique. Au mieux, ils devront suivre les différentes étapes du GSBPM pour accélérer la production statistique à travers l'IA agentique.

## Skills disponibles

| Skill | Ce qu'il fait |
| --- | --- |
| [`survey-apurement`](survey-apurement/) | Écrit des scripts d'apurement d'enquête en Stata ou en R, section par section, à partir du questionnaire et des données brutes, avec les rapports d'anomalies Excel et l'intégration de la codification. |

## Installer un skill

Un skill s'installe en copiant son dossier dans `~/.claude/skills/`.

Sous Windows (PowerShell) :

```powershell
git clone https://github.com/cae-ins/skills.git
Copy-Item -Recurse skills\survey-apurement "$HOME\.claude\skills\survey-apurement"
```

Sous macOS ou Linux :

```bash
git clone https://github.com/cae-ins/skills.git
cp -r skills/survey-apurement ~/.claude/skills/survey-apurement
```

Pour l'installer dans un seul projet, copier le dossier dans `.claude/skills/` à la racine de ce projet.

Sans `git`, le bouton « Code », puis « Download ZIP » de GitHub donne les mêmes fichiers.

## Utiliser `survey-apurement`

Ouvrir Claude Code dans le dossier de l'enquête, puis demander en langage courant. L'agent charge le skill de lui-même quand la demande porte sur l'apurement ; on peut aussi l'appeler par `/survey-apurement`.

```text
Voici le questionnaire et les exports Survey Solutions dans datain/. Fais l'inventaire,
extrais le dictionnaire des données et propose la carte des sections et des rosters.
```

```text
Écris le do-file d'apurement de la section Emploi dans le style du skill.
N'applique aucune correction métier : exporte les cas et étiquette tes propositions.
```

Le skill se suffit à lui-même. Il contient :

- `SKILL.md` : la marche à suivre, l'ordre de priorité des sources, les quatre contrôles par variable ;
- `references/base_apurement_reutilisable.md` : l'arborescence cible, l'ordre du pipeline, les modèles de code Stata, les conventions des rapports Excel, la codification, et les éléments de support à créer (fichier des chemins, sauvegarde protégée, contrat de sortie) ;
- `agents/openai.yaml` : la déclaration du skill pour Codex.

Ce qu'il ne fait pas : il ne code pas les professions ou les activités à la place des codeurs, et il ne valide pas une règle métier. Il propose, étiquette et exporte ; la décision reste au statisticien.

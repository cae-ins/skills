---
name: survey-capi-designer
description: Transforme un questionnaire papier (Word) en questionnaire CAPI Survey Solutions, de la lecture du papier jusqu'au questionnaire construit et compilé dans Designer. La méthode passe par une spécification JSON vérifiable (sections, rosters, questions, sauts traduits en conditions d'activation, validations, catégories réutilisables), un journal des décisions, un audit indépendant, puis l'écriture dans Designer par ses commandes internes depuis le navigateur, la compilation et le test dans Web Tester. USE THIS SKILL dès que l'utilisateur parle de questionnaire CAPI, de Survey Solutions, de Designer, de programmer, saisir, monter ou paramétrer un questionnaire d'enquête, de transformer un questionnaire Word ou papier en application de collecte, d'écrire des conditions d'activation ou des validations C# pour un questionnaire, de questionnaire OSEP, QUM ou ENQSP, ou quand il veut relire, corriger ou compléter un questionnaire déjà présent dans Designer. Ne sert pas à apurer les données collectées (voir survey-apurement).
---

# Du questionnaire papier au questionnaire Survey Solutions

Ce skill décrit une méthode en sept étapes, avec les scripts qui vont avec. Elle a servi à construire un questionnaire ménage de 428 éléments (tronc commun et deux modules), compilé sans erreur et sans écart avec sa spécification.

L'idée centrale : on n'écrit jamais directement dans Designer à partir du papier. On écrit d'abord une **spécification JSON**, un fichier qu'un programme peut vérifier et qu'un autre agent peut relire. Designer n'est que la dernière étape, et elle est mécanique. Ce détour a trois raisons :

- une erreur de logique coûte peu dans un JSON et cher dans Designer (plusieurs centaines d'éléments à retoucher à la main) ;
- les décisions prises devant une ambiguïté du papier restent écrites, avec le numéro de ligne du papier, au lieu d'être enfouies dans des conditions ;
- la construction devient rejouable : on corrige la spécification, on relance, et un comparateur dit ce qui diffère encore.

## Ce qu'il faut obtenir de l'utilisateur avant de commencer

1. Le questionnaire papier (`.docx`) et, s'ils existent, le manuel de l'enquêteur et les listes de codes (découpage administratif, nomenclatures).
2. L'unité d'observation et les niveaux : ménage, individus, autres répétitions. C'est ce qui décide des rosters.
3. Pour l'étape 6 seulement : l'adresse du questionnaire Designer dans lequel écrire. Il doit déjà exister et l'utilisateur doit y être connecté dans son navigateur. Ne jamais en créer un ni en choisir un soi-même.

Si une liste manque (elle est souvent « à insérer » dans le papier), ne pas l'inventer en silence : créer une catégorie provisoire dont les libellés commencent par « PROVISOIRE », et l'inscrire dans les points ouverts.

## Les sept étapes

### 1. Extraire le Word en texte balisé

```
python -I scripts/extraire_word.py <questionnaire.docx> <dossier>/questionnaire.txt
```

Chaque ligne du texte porte le style Word entre crochets (`[Heading 1]`, `[Question]`, `[Rule]`…) et les tableaux sont rendus ligne par ligne. Le script affiche les styles, les titres de niveau 1 et les préfixes de codes : c'est la carte du questionnaire. Les numéros de ligne de ce fichier servent ensuite de référence (`ligne_source`) à chaque élément créé. Besoin : `python-docx`.

Lire le texte **en entier** avant de rien écrire, annexes comprises. Les règles de passage et les contrôles de cohérence sont souvent regroupés dans une annexe, loin des questions qu'ils concernent.

### 2. Décider l'architecture

Avant d'écrire la moindre question, fixer par écrit, dans un fichier `conventions.md` du projet :

- les sections Designer et leur ordre ;
- les rosters : source, condition d'activation, nom ;
- les règles de nommage, les suffixes, les codes attribués aux modalités sans numéro (NSP, NC) ;
- les catégories réutilisables, avec leurs modalités exactes.

`references/format_specification.md` donne le format du JSON et les conventions qui ont fait leurs preuves (grilles, « Autre à préciser », exclusivité, sauts). Le lire avant cette étape. Ce fichier de conventions est ce qui permet à plusieurs agents d'écrire des modules différents dans le même format.

### 3. Écrire la spécification

Un fichier JSON par grand bloc (un tronc commun, puis un fichier par module). Pour un gros questionnaire, écrire d'abord le tronc et les conventions, puis confier les modules à des agents en parallèle, chacun avec le texte, les conventions et la spécification du tronc.

Au-delà d'une cinquantaine d'éléments, produire le JSON par un petit script Python (`gen_<bloc>.py`) plutôt qu'à la main : les grilles et les séries de questions semblables s'écrivent en boucle. Dans ce cas **le générateur est la source** : toute correction se fait dedans, puis on régénère. Une correction faite dans le JSON seul est perdue à la génération suivante.

Règles qui évitent les erreurs les plus coûteuses :

- Libellés et modalités repris du papier mot pour mot, codes compris, même irréguliers. Si le papier a une faute ou une incohérence, la transcrire, la noter comme anomalie, et laisser l'utilisateur trancher.
- Tout « aller à » et tout « à poser si » devient une condition d'activation des questions concernées. Une question non posée reste vide ; on ne crée pas de code « non concerné » pour un filtre qu'on peut calculer.
- Écrire chaque condition en pensant au cas où la question amont est encore vide (`null`). Une condition en « différent de » s'ouvre trop tôt ; une condition en « égal à » ou en liste de valeurs attend la réponse.
- Une validation est vraie quand la réponse est correcte.

### 4. Tenir le journal des décisions

Dans `decisions.md`, par bloc : les décisions prises, les écarts avec le papier, les anomalies du papier et leur traitement, les codes du papier non créés comme variables et pourquoi, un tableau « règle du papier → expression », et les points qui demandent une décision de l'utilisateur. Ce journal a deux lecteurs : l'utilisateur, qui tranche les points ouverts, et l'auditeur de l'étape 5.

### 5. Vérifier, puis faire auditer

```
python -I scripts/verifier_spec.py spec_tronc.json --source questionnaire.txt --decisions decisions.md --prefixe QM_
python -I scripts/verifier_spec.py spec_module.json --tronc spec_tronc.json --source questionnaire.txt --decisions decisions.md --prefixe QMG_
```

Le vérificateur contrôle la structure (identifiants, parents, noms de variables, catégories), les expressions (variables inconnues, constructions que Designer refuse) et la couverture (chaque code du papier est créé ou justifié dans le journal). Corriger jusqu'à zéro erreur ; lire les lignes « attention » et « info » une par une, elles signalent souvent un libellé retouché sans le vouloir.

Ensuite, faire relire par un agent qui n'a pas écrit la spécification, en lecture seule, avec le texte, les spécifications et le journal, sans lui donner de conclusion. `references/audit_et_test.md` donne ce qu'il doit chercher. Le vérificateur ne remplace pas cet audit : il ne sait pas si une condition traduit bien la règle du papier.

Appliquer les corrections dans les générateurs, régénérer, revérifier. Soumettre à l'utilisateur les points à trancher avant de construire.

### 6. Construire dans Designer

Lire `references/commandes_designer.md` avant de toucher au navigateur. En résumé :

1. Ouvrir dans le navigateur la page du questionnaire désigné par l'utilisateur. **Relire son titre par l'API et le comparer à ce que l'utilisateur a indiqué avant toute écriture.** La bibliothèque écrit sans confirmation dans le questionnaire dont on lui passe l'identifiant ; se tromper d'identifiant, c'est modifier le questionnaire de quelqu'un d'autre.
2. Mettre `scripts/designer_lib.js` et les JSON dans un dossier, le servir par `python -I scripts/serveur_local.py <dossier>`, et les charger dans la page par `fetch`.
3. Appeler `creer` par lots d'une quarantaine d'éléments, dans l'ordre de la spécification (tronc d'abord), et `verifier` après chaque lot.
4. Finir par `comparer` et `comparer_categories` : zéro écart attendu.

`creer` est rejouable : il crée ce qui manque et met à jour ce qui existe. Après une correction de la spécification, on relance simplement le lot concerné.

Ce que le skill ne fait pas sans demande explicite : créer ou supprimer un questionnaire, l'importer sur un serveur de collecte, le partager, toucher à un autre questionnaire que celui désigné.

### 7. Compiler et tester

`verifier` doit rendre zéro erreur. Les avertissements ne bloquent pas ; les lire tout de même une fois. Puis tester le parcours dans Web Tester (bouton TEST de Designer) avec des répondants fictifs choisis pour passer par chaque branche : `references/audit_et_test.md` donne la façon de bâtir le plan de test et les particularités de l'outil.

## Ce qu'on rend à l'utilisateur

Un compte rendu court : fichiers écrits, nombre d'éléments par bloc, résultat du vérificateur, résultat de `verifier` et de `comparer` dans Designer, tableau des contrôles de Web Tester, et la liste des points ouverts (listes provisoires, anomalies du papier, décisions à prendre). Dire sans détour ce qui n'a pas été testé.

## Fichiers du skill

| Fichier | À lire ou lancer quand |
|---|---|
| `references/format_specification.md` | avant d'écrire une spécification (étapes 2 et 3) |
| `references/commandes_designer.md` | avant d'écrire dans Designer (étape 6), ou pour étendre la bibliothèque |
| `references/audit_et_test.md` | pour l'audit (étape 5) et le test (étape 7) |
| `scripts/extraire_word.py` | étape 1 |
| `scripts/verifier_spec.py` | étape 5, et après chaque correction |
| `scripts/serveur_local.py`, `scripts/designer_lib.js` | étape 6 |

Lancer les scripts Python avec `python -I` : ils lisent des fichiers reçus de l'extérieur, et ce mode empêche Python de charger du code depuis le dossier courant.

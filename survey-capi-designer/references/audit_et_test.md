# Audit de la spécification et test du questionnaire

## 1. Audit indépendant (avant de construire)

L'audit est fait par un agent qui n'a pas écrit la spécification. On lui donne le texte tiré du Word, les fichiers JSON, les conventions et le journal des décisions. On ne lui donne pas d'avis sur leur qualité : un relecteur à qui l'on annonce que tout va bien le confirme. Il travaille en lecture seule et rend un rapport ; il ne corrige rien lui-même.

Ce qu'il doit chercher, par ordre de gravité :

**Ce qui empêchera la compilation.** Variables booléennes employées sans `== true`, `DateTime.Now`, opérandes nullables, variables citées qui n'existent pas, noms non conformes. `verifier_spec.py` en attrape une partie ; l'auditeur relit les expressions les plus longues une par une.

**Ce qui est faux par rapport au papier.**
- Chaque règle « à poser si », chaque renvoi « aller à », chaque puce de l'annexe de passage : la condition écrite donne-t-elle le même résultat, y compris quand la question amont est vide ? Une condition juste sur un entretien terminé peut s'ouvrir trop tôt en cours de saisie.
- Les exceptions (« sauf si… ») et les renvois qui sautent par-dessus un bloc.
- Les contrôles de cohérence demandés par le papier et absents de la spécification.
- Les grilles : même nombre de lignes au papier et dans la spécification.
- Un échantillon de libellés et de modalités comparé mot pour mot au papier.
- Les codes : numéros du papier respectés, pas de code employé deux fois avec deux sens.

**Ce qui est incohérent entre fichiers.** Même objet traité de deux façons dans deux modules (une borne présente ici et absente là, un code différent pour la même modalité), catégorie déclarée dans un module et utilisée par un autre, convention appliquée dans un fichier et pas dans l'autre, `ligne_source` qui pointe ailleurs.

**Ce que l'utilisateur doit trancher.** Chaque ambiguïté, avec la ligne du papier et une recommandation.

Forme du rapport : un verdict en quelques lignes, puis trois tableaux (bloquant, à corriger, à décider), chaque ligne avec le fichier, l'élément, le problème, la ligne du papier et la correction proposée. Les corrections se font ensuite dans les générateurs, et un comparateur avant/après (un diff des JSON) vérifie qu'elles ont toutes été appliquées et rien d'autre.

## 2. Test dans Web Tester

Le bouton TEST de Designer ouvre un entretien temporaire. Il ne modifie pas le questionnaire. Ne pas cliquer sur « Complete ».

### Bâtir le plan de test

Choisir des répondants fictifs pour que chaque branche du questionnaire soit prise par au moins l'un d'eux. Pour un questionnaire ménage à modules : un membre qui passe par tous les modules, un par module seul, un qui n'en prend aucun, et un membre non sélectionné. Puis lister les contrôles dans un tableau : numéro, ce qu'on fait, ce que la spécification prévoit, ce qu'on observe, verdict.

À couvrir au minimum :

- les lignes de chaque roster (qui apparaît où) ;
- chaque filtre de bloc ou de sous-section, dans les deux sens (une valeur qui active, une qui désactive) ;
- les enchaînements à exception (« sauf si… ») ;
- les variables calculées, lues par leurs effets puisqu'elles ne s'affichent pas ;
- les validations d'erreur et les avertissements portant sur plusieurs lignes d'un roster ;
- les dates : date future, date hors période ;
- un « Autre à préciser », un maximum de réponses, une modalité exclusive ;
- les modalités filtrées d'après une question précédente ;
- la section de clôture.

Rendre le tableau avec un bilan (conformes, partiels, anomalies, non vérifiés) et la liste de ce qui n'a pas été testé. Un contrôle fait sur deux valeurs parmi six est « partiel », pas « conforme ».

### Particularités de l'outil

- Une section ou une question désactivée et masquée est absente de la page et de la liste des sections ; elle n'est pas grisée. « Désactivée » se lit donc « absente ».
- Les lignes d'un roster ne sont visibles dans la barre latérale qu'une fois la section dépliée.
- Champ date : calendrier en lecture seule, la saisie au clavier ne marche pas ; passer par le champ Année puis un clic sur le jour, et relire la date obtenue (un décalage d'un jour a été observé).
- Pour lire un message d'erreur, filtrer sur le texte du message : les mêmes blocs contiennent aussi l'instruction de la question. Les messages portent le numéro de la validation entre crochets.
- Quand le maximum d'un choix multiple est atteint, aucune autre modalité ne se coche, modalité exclusive comprise : pour tester l'exclusivité, décocher d'abord.
- Par automatisation du navigateur : au plus deux changements de section par appel, sinon l'appel dépasse le délai (sans perte de données).
- Une validation qui compare à l'horodatage de début suppose que cet horodatage a été saisi : le renseigner en premier.

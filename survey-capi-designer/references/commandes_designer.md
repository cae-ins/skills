# Écrire dans Survey Solutions Designer par ses commandes internes

Sommaire : Principe · Précautions · Mise en route · Fonctions de la bibliothèque · Point d'accès et en-têtes · Charges utiles · Catégories réutilisables · Page de garde et masque · Pièges

## Principe

L'interface de Designer envoie chacune de ses modifications par `POST /api/command`. On peut rejouer ces appels par `fetch` depuis une page Designer ouverte : même origine, mêmes cookies de session, donc les droits de l'utilisateur connecté. `scripts/designer_lib.js` le fait à partir d'une spécification JSON.

Ces commandes ne sont pas documentées par l'éditeur. Elles ont été relevées dans le code de l'interface (`/js/*.js`) et vérifiées par relecture le 21/12/2026 sur `designer.mysurvey.solutions`. Une nouvelle version de Designer peut les changer : commencer chaque projet par un essai sur une section temporaire (une section, deux questions, `comparer`, puis suppression).

Pour retrouver une commande ou un champ : lire la source JavaScript de l'interface. Observer le réseau ne suffit pas (corps et en-têtes masqués par les outils de navigateur, et envelopper `fetch` ne capte pas les appels de l'application).

## Précautions

- N'écrire que dans le questionnaire désigné par l'utilisateur. Avant la première écriture, lire `/api/questionnaire/get/<q>` et comparer le titre à celui que l'utilisateur a donné.
- Les commandes s'exécutent sans confirmation et `DeleteGroup` supprime une section avec tout son contenu. Ne supprimer que ce que l'on a créé, ou ce que l'utilisateur demande de supprimer.
- Ne pas cliquer sur les boutons de partage, de publication ou d'import, et ne rien télécharger, sans demande.
- Le serveur local ne sert qu'à la construction : l'arrêter ensuite (par son identifiant de processus), et ne pas arrêter un processus qu'on n'a pas lancé soi-même.

## Mise en route

1. Copier dans un dossier de travail `designer_lib.js` et les fichiers JSON, puis lancer :
   ```
   python -I scripts/serveur_local.py <dossier> --port 8791
   ```
   Le serveur écoute sur `127.0.0.1` et n'autorise que l'origine de Designer (option `--origine` pour une installation locale de Designer).
2. Dans la page Designer du questionnaire (`…/q/details/<q>`, où `<q>` est l'identifiant à 32 caractères), par l'outil JavaScript du navigateur :
   ```js
   const B = 'http://127.0.0.1:8791/';
   (0, eval)(await (await fetch(B + 'designer_lib.js')).text());
   window.SPEC = await (await fetch(B + 'spec_tronc.json')).json();
   window.Q = location.pathname.split('/').pop();
   (await DL.api('/api/questionnaire/get/' + Q)).title   // à comparer au titre attendu
   ```
   Le chargement par `fetch` marche depuis la page HTTPS de Designer. L'état est perdu à chaque rechargement de la page : recharger la bibliothèque après une navigation.
3. Un lot dure plus que le délai de l'outil : le lancer sans `await` et relire le résultat par des appels courts.
   ```js
   window.RES = null;
   creer(Q, SPEC.elements.slice(0, 40), SPEC.categories).then(r => (window.RES = r), e => (window.RES = ['ECHEC ' + e.message]));
   ```
   puis, quelques secondes plus tard : `window.RES`.

Ordre de construction : les catégories et le tronc d'abord (un parent doit exister avant ses enfants, une catégorie avant la question qui la cite), puis les modules. Compter 0,3 à 0,7 seconde par élément ; des lots d'une quarantaine d'éléments conviennent. Lancer `verifier(Q)` après chaque lot : une erreur se corrige mieux quand on sait quel lot l'a introduite.

## Fonctions de la bibliothèque

- `await creer(q, elements, categories)` : envoie les catégories (créées si le nom n'existe pas, remplacées si le contenu diffère), puis chaque élément dans l'ordre. Crée ou met à jour : l'appel est rejouable. Renvoie `["ok N/M en X s", ...erreurs]`. Le parent doit exister, dans le même appel ou déjà créé avec le même `id` de spécification. La source d'un roster est retrouvée par son nom de variable dans tout le questionnaire.
- `await comparer(q, elements)` : relit l'arbre et chaque fiche, et renvoie seulement les écarts : absence, type, parent, libellé, variable, ordre relatif des frères, activation, masquage, instruction, filtre, validations, modalités, catégorie, maximum, affichage, valeurs spéciales, masque, page de garde, source du roster, expression de variable.
- `await comparer_categories(q, categories)` : codes, libellés et ordre de chaque catégorie ; liste aussi les catégories du questionnaire absentes de la spécification.
- `await verifier(q)` : compilation. Renvoie `erreurs n, avertissements m`, puis une ligne par code avec les variables concernées.
- `supprimer_section(q, idSpec[, true si identifiant Designer])`, `supprimer_categories(q, nom)`.

Identifiants : la bibliothèque les dérive d'un hachage de (questionnaire, `id` de spécification). Le même `id` donne donc toujours le même élément, ce qui rend `creer` rejouable ; en contrepartie, renommer un `id` après construction crée un second élément.

Correspondances : `radio` et `cases` = affichage par défaut ; `liste_deroulante` = `isFilteredCombobox: true` ; `ordonne` = `areAnswersOrdered: true`.

## Point d'accès et en-têtes

- `POST /api/command`, en-têtes `Content-Type: application/json`, `Accept: application/json`, `X-CSRF-TOKEN: <jeton>`.
- Jeton : cookie lisible par JavaScript dont le nom commence par `CSRF-TOKEN-D=` ; prendre `decodeURIComponent(document.cookie)` et la valeur qui suit ce nom.
- Corps : `{"type": "<NomCommande>", "command": "<chaîne JSON de la charge utile>"}`. La charge utile est une **chaîne** JSON placée dans le champ `command`.
- Réponse : 200 avec corps vide si la commande est acceptée ; sinon un statut différent de 200 et le message dans le corps.
- Identifiants d'éléments : générés par le client, 32 chiffres hexadécimaux sans tirets. Le serveur les renvoie avec tirets dans les fiches `edit*` et sans tirets dans l'arbre.
- Lecture (GET, `Accept: application/json`) : `/api/questionnaire/get/<q>` ; `/api/questionnaire/chapter/<q>?chapterId=` ; `editQuestion`, `editRoster`, `editStaticText`, `editVariable/<q>?questionId|rosterId|staticTextId|variableId=` ; `editGroup/<q>?groupId=` ; `verify/<q>`.

## Charges utiles

Champ `command`, avant mise en chaîne. `q` = identifiant du questionnaire.

| Commande | Charge utile |
|---|---|
| `AddGroup` (section : `parentGroupId: null` ; sous-section : parent = identifiant) | `{questionnaireId, groupId, title, condition: "", hideIfDisabled: false, isRoster: false, rosterSizeQuestionId: null, rosterSizeSource: "Question", rosterFixedTitles: null, rosterTitleQuestionId: null, parentGroupId, variableName: null}` ; `index` facultatif |
| `UpdateGroup` (section, sous-section) | même objet, avec `title`, `condition` (activation), `hideIfDisabled`, `variableName` |
| `AddGroup` roster | comme ci-dessus avec `isRoster: true, rosterSizeSource: "FixedTitles", fixedRosterTitles: [{value: 1, title: "a"}, {value: 2, title: "b"}]` |
| `UpdateGroup` roster dont la source est une question liste | `{questionnaireId, groupId, title, description: null, condition, hideIfDisabled, variableName, displayMode: "SubSection", isRoster: true, rosterSizeSource: "Question", rosterSizeQuestionId: <id de la question liste>, rosterTitleQuestionId: null}` (relu : `type: "List"`) |
| `DeleteGroup` | `{questionnaireId, groupId}` : sections, sous-sections, rosters, avec leur contenu |
| `AddDefaultTypeQuestion` | `{questionnaireId, parentGroupId, questionId}` : crée une question texte vide ; `index` facultatif |
| `UpdateTextQuestion`, `UpdateNumericQuestion`, `UpdateSingleOptionQuestion`, `UpdateMultiOptionQuestion`, `UpdateTextListQuestion`, `UpdateGpsCoordinatesQuestion`, `UpdateDateTimeQuestion` | `{questionnaireId, questionId, type, mask: null, validationConditions: [{expression, message, severity: "Error" \| "Warning"}], isPreFilled: false, scope: "Interviewer", commonQuestionParameters: {title, variableName, variableLabel: null, enablementCondition, hideIfDisabled, instructions, hideInstructions: false, optionsFilterExpression, geometryType: null, geometryInputMode: null, geometryOverlapDetection: null, isCritical: false}, …champs propres}` ; `type` ∈ `Text, Numeric, SingleOption, MultyOption, TextList, GpsCoordinates, DateTime` (la commande dit `MultiOption`, le type dit `MultyOption`) |
| champs propres Numeric | `isInteger, countOfDecimalPlaces: null, maxValue: null, useFormatting: false, isNonNegative: false, options: [{value, title}]` (les `options` sont les valeurs spéciales) |
| champs propres SingleOption | `areAnswersOrdered: false, maxAllowedAnswers: null, linkedToEntityId: null, categoriesId: null \| <id>, linkedFilterExpression: null, isFilteredCombobox, cascadeFromQuestionId: null, showAsListThreshold: null, showAsList: false, options: [{value, title}]` (`options: null` si `categoriesId`) |
| champs propres MultyOption | `areAnswersOrdered, maxAllowedAnswers: <n>, linkedToEntityId: null, linkedFilterExpression: null, yesNoView: false, isFilteredCombobox, categoriesId, options` |
| champs propres TextList | `maxAnswerCount` |
| champs propres DateTime | `isTimestamp` (vrai = horodatage), `defaultDate: null` |
| `UpdateFilteredComboboxOptions` | `{questionnaireId, questionId, options: [{value, title}]}` : obligatoire pour les modalités locales d'une liste déroulante, car le serveur ignore `options` dans la mise à jour de la question quand `isFilteredCombobox` est vrai |
| `DeleteQuestion` | `{questionnaireId, questionId}` |
| `AddStaticText` / `UpdateStaticText` / `DeleteStaticText` | `{questionnaireId, parentId, entityId, text}` / `{questionnaireId, entityId, text, attachmentName: null, enablementCondition, hideIfDisabled, validationConditions: []}` / `{questionnaireId, entityId}` |
| `AddVariable` / `UpdateVariable` / `DeleteVariable` | `{questionnaireId, entityId, parentId, variableData: {}}` / `{questionnaireId, entityId, variableData: {expression, name, type, label, doNotExport: false}}` ; `type` ∈ `LongInteger, Double, Boolean, String, DateTime` |
| `MoveQuestion` | `{questionnaireId, questionId, targetGroupId, targetIndex}` (testé) |
| `MoveGroup` / `MoveStaticText` / `MoveVariable` | même forme avec `groupId` ou `entityId`, `targetGroupId` ou `targetEntityId` (lus dans la source, non testés) |
| `UpdateQuestionnaire` | `{title, variable, questionnaireId, hideifDisabled, isPublic, defaultLanguageName}` (non testé) |
| `DeleteCategories` | `{questionnaireId, categoriesId}` |

Sans `index`, l'élément est ajouté à la fin de son parent : créer dans l'ordre voulu suffit.

## Catégories réutilisables

Autre point d'accès, en multipart : `POST /api/command/categories`, en-têtes `X-CSRF-TOKEN` et `Accept` (pas de `Content-Type` : le navigateur fixe la frontière), corps `FormData` :

- `file` : fichier TSV, `value<TAB>title` puis une ligne par modalité ;
- `command` : JSON `{questionnaireId, categoriesId, name, oldCategoriesId}`.

Création : `oldCategoriesId` = `categoriesId`, et **un identifiant neuf à chaque envoi** (réutiliser l'identifiant d'une catégorie supprimée ajoute des lignes à l'ancien contenu). Remplacement : comme l'interface, `oldCategoriesId` = identifiant actuel et `categoriesId` = identifiant neuf ; les questions qui citent la catégorie doivent ensuite être rejouées par `creer`.

Relecture : `/api/questionnaire/get/<q>` (champ `categories`) et l'export `GET /questionnaire/ExportOptions/<q>?type=tsv&isCategory=true&entityId=<id>`, lu par `fetch` sans rien télécharger.

## Page de garde et masque

- `"identification": true` place la question dans la section Cover. Création : `AddDefaultTypeQuestion` avec la couverture comme parent ; question existante ailleurs : `MoveQuestion`.
- Deux conditions pour que cela compile : `isPreFilled: true` (sans lui, WB0216 « aucune question d'identification ») et une **étiquette de variable** (sans elle, WB0309). La spécification n'en porte pas : la bibliothèque la tire du libellé (texte après le tiret long, 80 caractères au plus).
- `"masque": "####"` passe par le champ `mask` de `UpdateTextQuestion`.

## Pièges

1. Les commandes n'examinent pas les noms de variable : un nom invalide est accepté à l'écriture, et l'erreur n'apparaît qu'à la compilation (WB0122, WB0123). D'où `verifier` après chaque lot.
2. Un titre de questionnaire avec tiret long donne WB0097. Un questionnaire vide donne WB0001.
3. `editGroup` renvoie `{group: {…}, breadcrumbs}` ; les autres `edit*` renvoient l'objet à plat.
4. Dans l'arbre d'une section, le texte d'un texte statique est dans `text`, pas dans `title`.
5. Une substitution `%Variable%` vers une question pas encore créée donne WB0017 jusqu'à sa création : normal en cours de construction.
6. Deux rosters de même source liste, dont l'un est activé par une question de l'autre, compilent sans erreur.
7. Aucun avertissement ne bloque. Sont habituels : WB0225 (liste déroulante de moins de dix modalités), WB0228 (codes non consécutifs), WB0296 (mêmes modalités dans plusieurs questions), WB0218 et WB0232 (conditions identiques répétées), WB0223 (section courte), WB0203 (roster à une seule question).
8. L'outil JavaScript du navigateur peut filtrer certains caractères des chaînes renvoyées (`=`, `&`) : la bibliothèque les remplace dans ses messages (`≡`, `∧`).

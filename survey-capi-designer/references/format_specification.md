# Format de la spécification CAPI et conventions

Sommaire : 1. Format du JSON · 2. Architecture · 3. Grilles · 4. Choix multiples et « Autre » · 5. Sauts et « non concerné » · 6. Nommage et codes · 7. Expressions C# · 8. Catégories réutilisables · 9. Écarts habituels avec le papier

Les exemples utilisent des codes fictifs (`Q_B2`, `Q_D1`…). Dans un projet, on garde les codes du papier.

## 1. Format du JSON

Un objet `{"categories": [...], "elements": [...]}`, en UTF-8. C'est ce format que lisent `verifier_spec.py` et `designer_lib.js`.

### Catégories

`{"nom": "ech_satisf5", "options": [{"code": 1, "libelle": "Très insatisfait(e)"}, ...]}`. Nom de 32 caractères au plus. Une catégorie est déclarée une seule fois, dans le fichier du tronc si plusieurs modules s'en servent ; les autres fichiers la citent par son nom.

### Éléments

Liste **ordonnée** : c'est l'ordre de création dans Designer, et un parent précède toujours ses enfants. Clés communes :

- `id` : identifiant court, unique sur l'ensemble des fichiers (préfixer par une lettre propre à chaque module). Il sert à calculer l'identifiant Designer : le changer après construction crée un doublon.
- `parent` : `id` du parent, `null` pour une section.
- `kind` : nature de l'élément.
- `ligne_source` : numéro de ligne dans le texte tiré du Word.

| `kind` | Clés propres |
|---|---|
| `section` | `titre` |
| `sous_section` | `titre` ; facultatifs : `enablement`, `masquer_si_desactive` |
| `roster` | `var`, `titre`, `source` (`"liste"`), `source_var` (variable de la question liste), `enablement`, `masquer_si_desactive` |
| `texte_statique` | `texte` ; facultatifs : `enablement`, `masquer_si_desactive` |
| `variable` | `var`, `type_variable` (`entier`, `decimal`, `booleen`, `texte`, `date`), `expression` |
| `question` | `var`, `type`, `texte` ; facultatifs : `identification`, `instruction`, `options` ou `categorie`, `affichage`, `max`, `masque`, `valeurs_speciales`, `filtre_options`, `enablement`, `masquer_si_desactive`, `validations` |

Types de question : `texte`, `numerique_entier`, `numerique_decimal`, `choix_unique`, `choix_multiple`, `liste`, `date`, `horodatage`, `gps`.

- `texte` : libellé complet, qui commence par le code du papier et un tiret long : `Q_D1 — Au cours des 12 derniers mois…`. Le code en tête permet à l'enquêteur et au statisticien de se repérer entre papier, tablette et données.
- `instruction` : consigne pour l'enquêteur.
- `options` : `[{"code": 1, "libelle": "Oui"}]`. Pour un choix, exactement un des deux : `options` ou `categorie`.
- `affichage` : `radio` et `cases` (défauts), `liste_deroulante`, `ordonne` (choix multiple dont l'ordre de sélection compte).
- `max` : nombre maximal de réponses (choix multiple ou liste).
- `masque` : masque de saisie d'une question texte (`"####"` pour quatre chiffres).
- `valeurs_speciales` (numérique) : `[{"code": 999998, "libelle": "Ne sait pas"}]`.
- `filtre_options` : expression qui filtre les modalités, par exemple `Q_N1.Contains(@optioncode)`.
- `validations` : `[{"expression": "...", "message": "...", "niveau": "erreur" | "avertissement"}]`. L'expression est vraie quand la réponse est correcte. Messages courts, dans la langue de l'enquêteur.
- `enablement` : condition d'activation en C#. Absente : toujours active.
- `masquer_si_desactive` : `true` pour toute question ou groupe conditionnel, sauf raison contraire. L'enquêteur ne voit alors que ce qu'il doit poser.
- `identification` : `true` pour une question d'identification, placée en page de garde (Cover) quel que soit son `parent`.

Non couverts par la bibliothèque à ce jour : choix liés à un roster, cascades, étiquettes de variables hors page de garde, traductions, pièces jointes, rosters à titres fixes ou à source numérique. S'il en faut, voir `commandes_designer.md` pour étendre.

## 2. Architecture

- Un niveau par unité d'observation. Pour un questionnaire ménage : sections du ménage (identification, composition, clôture), puis le questionnaire individuel.
- Les membres : une question `liste` (les prénoms) déclenche un roster qui porte leurs caractéristiques. Le numéro de ligne du papier n'est pas saisi, c'est la ligne du roster.
- Questionnaire individuel : **une section Designer par bloc du papier, chacune avec un roster de même source** (la question liste), plutôt qu'un seul roster géant. Chaque roster s'active sur la condition de sélection de l'individu. Depuis une ligne, les variables des autres rosters de même source sont accessibles directement par leur nom.
- Un module conditionnel (posé à une partie des répondants) est un roster dont la condition d'activation ajoute le filtre du module à la condition de sélection.
- Pas de sous-sous-sections : sous un roster, un seul niveau de sous-sections ; les rubriques plus fines du papier se rendent par l'ordre des questions, au besoin par un texte statique.
- Le texte d'introduction, les consignes et les définitions du papier deviennent des textes statiques.
- Horodatage de début en tête, horodatage de fin en fin. Ils servent aussi de date de référence dans les validations (voir § 7).

## 3. Grilles d'items

Pas de roster fixe en matrice. Un texte statique porte l'énoncé de la grille et ses consignes ; chaque ligne est une question à choix unique qui cite une catégorie réutilisable. Libellé de ligne : code de la ligne, tiret long, libellé de la ligne (`Q_C7a — Voir`). Les lignes se numérotent `_1` à `_n` ou se lettrent, selon le papier.

Une colonne « Raison » ou « Expliquer si 1 ou 2 » devient une question texte par ligne : `<ligne>_r`, activée par `<ligne>.InList(1, 2)`.

Le texte statique d'une grille conditionnelle porte la même condition que ses lignes, sinon l'énoncé s'affiche seul.

## 4. Choix multiples et « Autre »

- Maximum de réponses : champ `max`.
- Modalité exclusive (« Aucun », « Rien », « Ne sait pas ») : validation `!self.Contains(5) || self.Length == 1`, niveau `erreur`.
- « Autre : ___ » avec un blanc visible au papier : question texte `<var>_aut`, activée par `<var>.Contains(<code>)` (choix multiple) ou `<var> == <code>` (choix unique). Sans blanc au papier, pas de `_aut`. Dans le libellé de la modalité, écrire « Autre », sans le blanc imprimé.
- Modalités à reprendre d'une question précédente (« parmi les raisons citées, la principale ») : choix unique sur la même catégorie, avec `filtre_options`.
- Une catégorie réutilisable ne peut pas recevoir une modalité de plus dans une seule question. S'il faut « la liste plus Aucun », créer deux catégories et noter qu'elles doivent rester alignées.

## 5. Sauts et « non concerné »

- Tout « → aller à X » se réécrit comme condition d'activation de chaque question sautée.
- Une question non posée reste vide. Un « NC » que le papier relie à un filtre calculable devient une désactivation, pas un code.
- Un « NC » imprimé comme une vraie réponse, sans filtre calculable, reste une modalité ; ajouter si possible un avertissement de cohérence avec la question qui permet de le déduire.
- Un filtre qui dépend d'une information non collectée (« si le répondant accompagnait une telle personne ») ne se calcule pas : poser la question à tous avec la modalité NC, et le noter.
- Une consigne « coder 9 si… » sur une question que l'on désactive à la place change le dénominateur à l'analyse : l'écrire dans le journal, à destination du plan de tabulation.

## 6. Nommage et codes

- Variable : code du papier tel quel. Au plus 32 caractères ; lettres, chiffres et tiret bas ; commence par une lettre ; pas de tiret bas double ni final.
- Suffixes : `_aut` autre à préciser, `_r` raison, `_mois`, `_an`, `_mt` montant, `_nb` nombre. Tout suffixe ajouté se déclare dans les conventions du projet.
- Rosters : `r_<bloc>`. Catégories : préfixe `ech_` pour les échelles.
- Codes du papier gardés tels quels, même irréguliers (trous dans la numérotation). Les codes à deux chiffres (`01`) deviennent des entiers.
- Modalités sans numéro au papier : choisir une règle et s'y tenir (par exemple NSP = 8, NC = 7), sauf quand le papier en donne un autre.
- Montants et durées avec cases à cocher (« gratuit », « ne se souvient pas ») : question numérique avec `valeurs_speciales`, en prenant des codes hors de la plage des vraies réponses.
- Un code qui en heurte un autre (« 09 NSP » sur un mois, où 9 est septembre) : prendre une valeur spéciale distincte et noter l'écart.

## 7. Expressions C#

- Choix unique et numérique : `Q_D1 == 1`, `Q_D5.InList(1, 2, 3)`, `Q_D5 == null`. Choix multiple : `X.Contains(3)`, `X.ContainsAny(1, 2)`, `X.Length`.
- `self` : la question elle-même, dans une validation. `@optioncode` : code d'une modalité, dans un filtre. `@rowcode` : code de la ligne du roster. `%rostertitle%` et `%NomDeVariable%` : textes substitués dans un libellé.
- Agrégat sur un roster : `r_B.Count(x => x.Q_B9 == 1 && x.Q_B8.InList(1, 2, 3)) <= 3`.

Pièges constatés à la compilation ou au test :

| Piège | Ce qu'il faut écrire |
|---|---|
| Une variable calculée est nullable : un booléen est un `bool?` et ne s'emploie pas seul comme condition, ni comme opérande de `\|\|` | `ma_var == true` |
| `DateTime.Now` est refusé (erreur WB0118) | comparer à une question `horodatage` de début d'entretien : `Q_A10 == null \|\| self <= Q_A10` ; année : `Q_A10.Value.Year` |
| Un choix multiple vide vaut `null` : `X.Length > 0` dépend de la gestion d'exception | `IsAnswered(X) && X.Length > 0` |
| Une question non posée est vide : `Q == 1` est faux, mais `!Q.InList(1, 2, 3)` et `Q != 3` sont vrais | écrire la condition pour que le vide donne le résultat voulu ; préférer la forme positive (`Q_D5 == 4 \|\| Q_D3 == 2`) |
| Une variable calculée doit rester `null` tant que ses sources sont vides | `(A == null \|\| B == null) ? (long?)null : (…)` avec des littéraux `1L`, `2L` |
| Expression régulière (`Regex.IsMatch`) : compilation non garantie | un masque de saisie (`masque`) |
| Une validation ne se relance que sur la ligne modifiée : un contrôle sur l'ensemble du roster peut rester muet sur une ligne déjà saisie | le savoir, et le dire dans le journal |
| Titre du questionnaire avec tiret long | erreur WB0097 ; caractères admis : lettres, chiffres, `( ) \ / _ -` et espace |

## 8. Catégories réutilisables

Créer une catégorie dès qu'une échelle sert dans plusieurs questions (toute grille en a une). Les libellés reprennent le papier mot pour mot : si deux échelles diffèrent d'un mot ou d'un genre (« Très mauvais » et « Très mauvaise », « Ni facile ni difficile » et « Ni difficile ni facile »), ce sont deux catégories. Ne pas tordre une catégorie existante pour l'adapter.

Une échelle utilisée une seule fois reste en `options` dans la question.

Familles courantes, à nommer selon le projet : oui/non (avec ou sans NSP), sexe, lien avec le chef de ménage, qualité à cinq niveaux (avec NSP, avec NC), satisfaction, facilité, degré (« pas du tout » à « tout à fait »), confiance, résultat de l'entretien.

Tenir dans les conventions du projet un tableau « nom → modalités exactes » : c'est lui que lisent les agents qui écrivent les modules.

## 9. Écarts habituels avec le papier

À noter dans le journal chaque fois qu'ils sont pris :

- date et heure saisies à la main → `horodatage` ; latitude et longitude → question `gps` ;
- tableau des membres à dix lignes → question liste avec un maximum plus large ;
- numéro de ligne, numéro d'ordre → non saisis (ligne du roster) ;
- `[NOM]` dans un libellé → `%rostertitle%` ;
- question composite du papier (« nom, localité, code ») → plusieurs questions sous un texte statique ; mois et année → deux numériques avec validations croisées ;
- âge : date de naissance, sinon âge déclaré, plus une variable calculée et un avertissement d'écart avec l'âge du tableau des membres ;
- accord parental et autres consignes conditionnelles → texte statique avec condition.

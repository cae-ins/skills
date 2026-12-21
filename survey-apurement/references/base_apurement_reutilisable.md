# Base d'apurement reutilisable

Ce document definit un style d'apurement d'enquete. Il a ete etabli sur une
enquete aupres des menages deja apuree, puis generalise. Il sert de reference
pour generer des scripts Stata ou R sur n'importe quelle enquete, avec son
propre questionnaire et ses propres donnees brutes.

Il se suffit a lui-meme : aucun depot externe n'est necessaire. Les noms de
variables et de fichiers cites en exemple sont des illustrations, a remplacer
par ceux de l'enquete traitee.

La logique a conserver n'est pas seulement du code. Elle combine le
questionnaire, les donnees, les rapports Excel produits pendant l'apurement, les
fichiers de codification et les regles metier proposees puis validees.

## Sources a utiliser

Pour une nouvelle enquete, la base d'apurement doit partir de quatre sources.

1. Questionnaire et documentation
   - sections, rosters, filtres, conditions d'activation ;
   - conditions de validation et messages Survey Solutions ;
   - manuel de l'enqueteur et instructions aux agents, si disponibles ;
   - categories et nomenclatures.

2. Donnees brutes
   - dictionnaire extrait automatiquement des fichiers `.dta` ;
   - types, formats, labels de variables, labels de valeurs ;
   - modalites observees, plages min/max, taux de manquants ;
   - cles primaires, doublons, rosters et relations menage-individu ;
   - valeurs sentinelles comme `.a`, `9998`, `99999998`, `99999999`,
     `##N/A##`.

3. Rapports Excel d'apurement
   - exports d'anomalies produits par les scripts ;
   - fichiers "Autre a preciser" ;
   - fichiers de cas terrain ou de corrections a valider ;
   - fichiers de codification et referentiels externes, quand ils existent.

4. Logique metier
   - controles demographiques, temporels, economiques et statistiques ;
   - coherence entre sections ;
   - plausibilite des montants, durees, ages, dates, niveaux scolaires ;
   - regles proposees par raisonnement, separees des regles explicitement
     documentees.

## Architecture cible

Le projet d'apurement suit une architecture en couches.

```text
datain/staging   snapshot brut immuable
datain/brute     copie de travail modifiable
datain/standard  bases intermediaires par section
dataout/standard sections apurees
dataout          bases finales et rosters annexes
document         rapports Excel, anomalies, codification
program          scripts metier
tools            validations, transferts, orchestration
logs             logs horodates
```

Pour une nouvelle enquete, garder cette separation : ne jamais apurer sur
l'unique copie du brut. Reinitialiser la copie de travail avant chaque run.

La nouvelle enquete peut arriver avec une structure tres differente. Dans ce
cas, commencer par inventorier les fichiers, identifier les donnees brutes, les
questionnaires, les documents de codification et les sorties existantes, puis
creer ou modifier les dossiers pour retrouver une architecture de travail
equivalente. Les deplacements de fichiers doivent preserver l'original : copier
vers `datain/staging` ou archiver explicitement avant de deplacer.

## Ordre du pipeline

Le pipeline suit un ordre stable.

1. Initialisation des chemins, logs et parametres globaux.
2. Reconstruction de la copie brute depuis le snapshot immuable.
3. Protections contre les sauvegardes dans le mauvais fichier.
4. Corrections globales avant standardisation : doublons, non-residents,
   individus non classables.
5. Traitement des champs "Autre a preciser".
6. Integration des codifications externes.
7. Standardisation par section.
8. Apurement metier section par section.
9. Controle du contrat de sortie.
10. Fusion finale des bases principales et conservation des rosters annexes.
11. Publication ou transfert apres validation.

## Style des do-files

Chaque section commence par charger sa base standardisee, puis ajoute les
variables de contexte par `merge`.

Conventions recurrentes :

- chemins stockes dans des globals definis par un fichier parent,
  `parentfile.do` (voir « Elements de support a creer ») ;
- un do-file par section de questionnaire ;
- noms de fichiers proches des sections, prefixes par le niveau d'observation :
  par exemple `MENAGE_S01_...` pour une section menage, `INDIV_S04_...` pour
  une section individu ;
- `cap drop _merge` avant les merges ;
- `drop if _merge!=3` quand la section exige une correspondance stricte ;
- `commentaire` cree pour expliquer les anomalies exportees ;
- nettoyage des chaines avec `ustrregexra()` et `strltrim()` ;
- conversion locale de `##N/A##` en vide quand cette sentinelle ne doit plus
  etre analysee comme une reponse ;
- sauvegarde finale unique de la section dans `dataout/standard`.

Structure type d'une section :

```stata
use "$datain_standard\SECTION.dta", clear

cap drop _merge
merge ... using "...", keepus(...)
drop if _merge!=3
cap drop _merge

cap drop commentaire
gen commentaire = ""

* Question Q1
count if missing(Q1) & <univers>
if r(N)>0 {
    replace commentaire = "..." if missing(Q1) & <univers>
    export excel <ids> <contexte> Q1 commentaire ///
        using "$folderpath/document/Q1_Manquants.xlsx" ///
        if missing(Q1) & <univers>, firstrow(varl) replace
}

count if !missing(Q1) & !(<univers>)
count if !inlist(Q1, 1, 2, 3) & !missing(Q1)

save "$standard_individu\SECTION.dta", replace
```

Dans ce modele :

- `<ids>` : les cles de l'enquete. Avec Survey Solutions, `interview__key`
  pour un fichier menage, plus l'identifiant du roster (par exemple
  `membres__id`) pour un fichier individu ;
- `<contexte>` : les variables qui permettent a un relecteur de situer le cas
  (region, departement, equipe, enqueteur) ;
- `<univers>` : la condition qui dit qui devait repondre a la question, tiree
  du questionnaire ;
- `$folderpath`, `$datain_standard`, `$standard_individu` : globals de chemins
  definis dans `parentfile.do`.

## Les quatre controles par question

Chaque question recoit les memes controles, dans le meme ordre.

1. Valeurs manquantes : les personnes qui devaient repondre ont-elles repondu ?
2. Sauts : les personnes qui ont repondu avaient-elles le droit de repondre ?
3. Domaine : les valeurs sont-elles dans les modalites ou plages autorisees ?
4. Vraisemblance : la reponse est-elle plausible au regard des autres variables ?

Ces controles doivent etre generes automatiquement a partir du questionnaire,
puis completes par des regles metier.

## Traitement des anomalies

Les actions ne doivent pas etre melangees.

- Exporter : cas ambigus, decision terrain necessaire, correction non certaine.
- Corriger : cas deterministes deduits des autres variables.
- Vider : reponse presente alors que le saut interdit la question.
- Recoder : texte "Autre" rattache a une modalite existante.
- Supprimer : individu, menage ou entretien non exploitable selon une regle
  globale validee.
- Conserver : anomalie documentee mais non bloquante.

Les corrections par identifiant (`interview__key`, `membres__id`) sont possibles
mais doivent rester des decisions ciblees, issues d'une validation ou d'un
rapport d'anomalie.

## Rapports Excel

Les sorties Excel font partie integrante du processus d'apurement. Elles ne sont
pas de simples artefacts.

Ordre de grandeur : sur l'enquete qui a servi a etablir ce style, les scripts
ont produit 277 rapports Excel d'anomalies dans `document/`, soit environ
85 319 lignes exportees, auxquels s'ajoutent 7 fichiers de codification ou
referentiels dans `document/codification/`.

Typologie des rapports :

- `*_Manquants`, `*_NA`, `Sans_Age` : valeur attendue absente ou sentinelle
  non exploitable ;
- `Erreur_*`, `Err_*` : rapport d'erreur par section ou question ;
- `*_coh*`, `*_Incoherants`, `*_vraissenblance` : coherence ou plausibilite ;
- `*_saut` : reponse presente hors univers ;
- `*_Aut`, `*_autre` : champ "Autre a preciser" a recoder ou examiner ;
- noms par variable (`<VAR>__<code>.xlsx`, par exemple `Q7__1.xlsx`) : controle
  d'une modalite de question a choix multiples.

Colonnes recurrentes :

- identifiants : `interview__key`, parfois `membres__id` ;
- contexte geographique ou operationnel : region, departement, sous-prefecture,
  equipe, enqueteur ;
- variables controlees et variables de contexte ;
- `commentaire` quand la decision ou l'anomalie doit etre explicitee.

Regle de generation :

```stata
count if <condition_anomalie>
if r(N)>0 {
    export excel <ids> <contexte> <variables> commentaire ///
        using "$folderpath/document/<nom_rapport>.xlsx" ///
        if <condition_anomalie>, firstrow(varl) replace
}
```

Un export conditionnel doit toujours etre garde par `if r(N)>0`.

Pour une autre enquete, les rapports Excel doivent etre relus apres le premier
run. Ils servent a :

- enrichir les recodages d'`Autre a preciser` ;
- confirmer ou refuser des corrections proposees ;
- documenter les anomalies qui restent ;
- transformer des cas manuels repetitifs en regles de correction ;
- garder une trace des arbitrages metier.

## Codification

La codification est traitee comme une etape centrale, avant les sections qui en
dependent.

Elle n'est toutefois pas toujours disponible au debut. La codification des professions, activites et "Autres a preciser"
reste souvent un travail manuel. Le code doit donc savoir produire les exports
a coder, bloquer ou signaler l'absence des fichiers attendus, puis integrer les
classements une fois qu'ils ont ete fournis. Il ne faut pas inventer une
codification finale sans validation humaine.

Etapes de l'integration :

- verifier que tous les fichiers attendus existent ;
- importer les Excel de codification ;
- normaliser les noms de colonnes cles ;
- convertir les identifiants numeriques si necessaire ;
- verifier l'unicite avec `isid` ;
- fusionner sur les cles metier ;
- reporter les membres sans correspondance et les cles hors base ;
- supprimer `_merge == 2` apres diagnostic ;
- appliquer les labels de referentiel ;
- creer les variables derivees de branche ou de nomenclature.

Pour une autre enquete, creer une etape similaire si des nomenclatures externes
sont necessaires : professions, activites, produits, regions, classifications
sectorielles, diagnostics medicaux, etc.

## Regles metier generiques a proposer

Ces regles ne remplacent pas le questionnaire. Elles doivent etre marquees comme
propositions jusqu'a validation.

- Menage : un menage final doit avoir au moins un individu eligible.
- Individu : age et sexe doivent etre exploitables pour les analyses de base.
- Residence : residents, visiteurs et non-residents doivent etre distingues
  avant fusion.
- Age : coherence avec date de naissance, statut scolaire, lien de parente,
  activite, mariage, fecondite selon le sujet de l'enquete.
- Education : niveau atteint, classe, diplome, annee d'obtention et age doivent
  rester plausibles ensemble.
- Emploi : le statut d'emploi doit commander les sections emploi principal,
  secondaire, chomage, recherche et disponibilite.
- Temps : heures, jours, mois, annees et distances doivent respecter les unites.
- Revenus et montants : detecter zeros impossibles, montants trop faibles,
  montants trop eleves, confusion d'unite ou de periodicite.
- Roster : verifier unicite des cles, nombre d'occurrences attendu et fusion
  impossible en `1:1` quand le roster contient plusieurs lignes par individu.
- Choix multiples : variables `VAR__*` doivent etre coherentes avec les champs
  "Autre", les modalites exclusives et les sauts.

## Generation Stata

Le code Stata genere suit ces regles :

- procedural, lisible, par section ;
- commentaires courts avant chaque bloc de question ;
- `count if` avant correction ou export ;
- `replace` explicite pour les corrections ;
- `foreach` et `forvalues` pour les batteries de questions ;
- `local eligible_<section>` pour les univers complexes ;
- `save` final par section ;
- validations Python facultatives autour de Stata pour bloquer les erreurs
  recurrentes.

## Generation R

Quand le langage demande est R, conserver la meme logique tout en utilisant des
outils R idiomatiques :

- `haven::read_dta()` et `haven::write_dta()` pour preserver les labels ;
- `dplyr` pour les controles, corrections et jointures ;
- `labelled` ou `sjlabelled` si les labels doivent etre manipules ;
- `readxl` pour les codifications Excel ;
- `writexl` ou `openxlsx` pour les rapports d'anomalies ;
- une fonction utilitaire `export_if_any(data, condition, path, cols)` pour
  reproduire le garde `count if` ;
- un script par section, source par un orchestrateur principal.

## Elements de support a creer

Les modeles ci-dessus supposent trois elements. S'ils n'existent pas dans le
projet, les creer avant les scripts de section.

### Fichier parent des chemins

`program/parentfile.do` definit les globals utilises partout, puis appelle les
scripts dans l'ordre du pipeline. Squelette :

```stata
clear all
set more off

global folderpath        "<racine du projet>"
global datain_staging    "$folderpath/datain/staging"
global datain_brute      "$folderpath/datain/brute"
global datain_standard   "$folderpath/datain/standard"
global standard_menage   "$folderpath/dataout/standard/menage"
global standard_individu "$folderpath/dataout/standard/individu"

cap log close
local horodatage = subinstr("`c(current_date)'_`c(current_time)'", ":", "", .)
local horodatage = subinstr("`horodatage'", " ", "_", .)
log using "$folderpath/logs/apurement_`horodatage'.log", replace

do "$folderpath/program/00_reinitialisation.do"   // staging -> brute
do "$folderpath/program/01_corrections_globales.do"
* ... un do-file par section, dans l'ordre du questionnaire
do "$folderpath/program/99_contrat_sortie.do"

log close
```

Adapter les noms de globals et de dossiers a l'enquete ; garder un seul
endroit ou les chemins sont definis.

### Sauvegarde protegee

Une sauvegarde protegee refuse d'ecrire dans le snapshot brut et verifie que la
base n'a pas perdu sa cle. Exemple de programme a definir une fois et a
appeler a la place de `save` quand on modifie la copie de travail :

```stata
cap program drop save_protege
program define save_protege
    syntax anything(name=chemin), CLEs(varlist)
    if strpos(`chemin', "datain/staging") | strpos(`chemin', "datain\staging") {
        display as error "Ecriture interdite dans le snapshot brut"
        exit 198
    }
    isid `cles'
    save `chemin', replace
end

* usage : save_protege "$datain_brute/MEMBRES.dta", cles(interview__key membres__id)
```

### Contrat de sortie

Le contrat de sortie est la liste des conditions que les bases apurees doivent
remplir avant la fusion finale. Il s'ecrit comme un script de controles qui
s'arrete a la premiere condition fausse. Contenu minimal :

- chaque fichier attendu existe dans `dataout/standard` ;
- chaque fichier est unique sur sa cle (`isid`) ;
- le nombre de menages et d'individus est celui attendu apres les suppressions
  validees ;
- les variables obligatoires pour l'analyse (age, sexe, poids si disponible)
  n'ont plus de manquant non documente ;
- aucune variable de travail (`_merge`, `commentaire`) ne reste dans les bases
  finales ;
- les rosters a plusieurs lignes par individu sont listes comme annexes et ne
  sont pas fusionnes en `1:1`.

```stata
use "$standard_individu/INDIV_S01.dta", clear
isid interview__key membres__id
assert !missing(age) & !missing(sexe)
capture confirm variable _merge
assert _rc != 0
```

## Contrat minimal pour une nouvelle enquete

Pour appliquer cette base a une enquete, il faut produire au minimum :

1. un rapport dictionnaire des donnees brutes ;
2. une matrice des sections et rosters ;
3. une matrice des regles : variable, univers, domaine, saut, plausibilite,
   action ;
4. des scripts d'initialisation et de standardisation ;
5. des scripts d'apurement par section ;
6. des rapports Excel d'anomalies ;
7. un contrat de sortie avant fusion ;
8. une base finale et les rosters annexes non fusionnables.

## Discipline de decision

Dans le code et dans les rapports, distinguer explicitement :

- `questionnaire` : regle lue dans le questionnaire ;
- `donnees` : anomalie observee dans les donnees ;
- `metier_propose` : correction proposee par raisonnement ;
- `metier_valide` : correction acceptee ou issue d'un arbitrage ;
- `terrain` : cas a retourner aux agents ou superviseurs.

Cette separation evite de transformer une intuition plausible en correction
silencieuse.

Ordre de priorite :

1. Les regles metier du questionnaire sont prioritaires : filtres,
   conditions d'activation, validations, univers et instructions.
2. Le manuel de l'enqueteur, quand il existe, sert a interpreter les concepts,
   les consignes de collecte, les definitions et les cas limites.
3. Les constats issus des donnees et des rapports Excel servent a documenter
   les anomalies et a guider les corrections.
4. Les coherences proposees par connaissance generale du domaine sont utiles
   mais secondaires. Elles doivent etre documentees comme `metier_propose`
   tant qu'elles n'ont pas ete validees.

Si une coherence proposee contredit le questionnaire, ne pas corriger
automatiquement. Exporter le cas, signaler le conflit et demander validation.

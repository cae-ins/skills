---
name: survey-apurement
description: Generate, adapt, audit, or scaffold survey data-cleaning/apurement workflows in Stata or R from questionnaires, Survey Solutions exports, Stata .dta files, Excel anomaly reports, codification workbooks, and business rules. Use when Codex must create section-by-section cleaning scripts, extract data dictionaries, build anomaly exports, handle manual "Autre a preciser" or codification processes, validate survey skips/domains/plausibility, or apply the section-by-section apurement style defined in this skill to a new survey.
---

# Survey Apurement

Use this skill to build or review survey apurement pipelines. The skill is self-contained: the layout, the code style, the report conventions and the decision rules are all defined here and in `references/base_apurement_reutilisable.md`. No external repository is needed.

## Core Rule

Treat apurement as a workflow, not only as code. Always separate:

- questionnaire rules: filters, skips, domains, validation messages;
- enumerator manual: definitions, instructions, concepts, and edge cases when available;
- data evidence: observed missingness, labels, sentinels, ranges, duplicates;
- Excel reports: anomalies, manual review files, "Autre a preciser", codification returns;
- business reasoning: proposed rules that need validation;
- validated decisions: corrections already approved or encoded in source files.

Do not silently turn a proposed business rule into a definitive correction.

## Rule Priority

Apply this source hierarchy:

1. Questionnaire business rules first: filters, activation conditions, validations, universes, and explicit instructions.
2. Enumerator manual second, when available: use it to interpret concepts, definitions, collection instructions, and edge cases.
3. Data and Excel reports third: use observed anomalies, manual review reports, and codification returns to guide corrections.
4. General domain knowledge last: document these checks as `metier_propose` unless the user validates them.

If a proposed domain coherence conflicts with the questionnaire, do not correct automatically. Export or document the case and ask for validation.

## Per-variable Procedure

For each variable, apply these four apurement steps in order:

1. Missingness: check that everyone who should answer has answered.
2. Skip/universe coherence: check that everyone who answered had the right to answer.
3. Legal domain: check that observed values belong to the allowed modalities or numeric range.
4. Plausibility: check consistency with related variables, dates, ages, durations, amounts, rosters, and survey-specific business logic.

For every failed step, decide explicitly between export for manual review, deterministic correction, recoding, clearing out-of-universe values, deletion, or documented conservation.

## Start Here

For substantial work, read `references/base_apurement_reutilisable.md`. It defines the target folder layout, the pipeline order, the Stata style, the Excel report role, the codification workflow, the R/Stata generation rules, and the supporting pieces to create when they do not exist (path file, protected save, output contract).

For quick edits, follow this condensed workflow:

1. Inventory inputs: questionnaire, `.dta` files, Excel reports, codification files, scripts, logs.
2. Normalize the project layout when needed: create the target folders, copy raw inputs into an immutable staging layer, and adapt paths.
3. Extract a data dictionary from `.dta`: variables, labels, value labels, types, formats, missing rates, observed modalities, min/max, keys.
4. Map sections and rosters: identify household, individual, and roster files; decide which outputs can be fused `1:1` and which remain annexes.
5. Build rules per variable: universe, missing check, skip check, domain check, plausibility check, action.
6. Generate section scripts in the local style: explicit `count if`, guarded Excel exports, deterministic `replace`, comments before question blocks, final `save`.
7. Generate or update Excel anomaly exports; treat them as part of the apurement process.
8. Integrate manual codification only when files exist and keys validate.
9. Produce a final output contract before fusion.

## Project Restructuring

Do not assume the incoming survey folder already follows the target layout described in the reference file.

When structure differs:

- inventory before editing: data, questionnaires, scripts, Excel files, outputs, logs;
- create missing folders such as `datain/staging`, `datain/brute`, `datain/standard`, `dataout`, `document`, `program`, `tools`, `logs`;
- copy raw files into `datain/staging` instead of modifying originals in place;
- create `datain/brute` as the mutable working copy;
- preserve existing user files and unrelated changes;
- adapt path globals or configuration files to the new layout;
- only move files when the destination is clear; otherwise copy and document the source;
- keep questionnaire, codification inputs, anomaly reports, and outputs separated.

## Manual Codification And Other Specify

Do not assume codification is available.

For professions, activities, products, diseases, sectors, and "Autre a preciser":

- first generate clean Excel exports for manual classification;
- include identifiers and context columns needed by the classifier;
- keep the original text field, related closed question, and useful variables for interpretation;
- create integration code that validates returned workbooks before merge;
- block or warn when expected codification files are missing;
- never invent final codes unless the user explicitly asks for a provisional suggestion file.

If asked to help classify manually, produce a proposed coding table and label it as `metier_propose` until the user validates it.

## Stata Style

Prefer a procedural style, one do-file per questionnaire section. In the template, `<ids>` stands for the survey's keys (for Survey Solutions: `interview__key`, plus the roster id for individual-level files) and `<contexte>` for the variables a reviewer needs to locate the case (region, team, interviewer). Path globals are defined once in a parent file (see the reference file).

```stata
use "$datain_standard\SECTION.dta", clear

cap drop _merge
merge ... using "...", keepus(...)
drop if _merge!=3
cap drop _merge

cap drop commentaire
gen commentaire = ""

count if <condition_anomalie>
if r(N)>0 {
    replace commentaire = "..." if <condition_anomalie>
    export excel <ids> <contexte> <variables> commentaire ///
        using "$folderpath/document/<rapport>.xlsx" ///
        if <condition_anomalie>, firstrow(varl) replace
}

count if !missing(Q1) & !(<univers>)
count if !inlist(Q1, 1, 2, 3) & !missing(Q1)

save "$standard_individu\SECTION.dta", replace
```

Required patterns:

- guard conditional `export excel` with `count if` and `if r(N)>0`;
- use `local eligible_<section>` for complex universes;
- keep `commentaire` for exported ambiguous anomalies;
- use `foreach` or `forvalues` for multi-response variables `VAR__*`;
- use protected save helpers when modifying raw working copies;
- preserve immutable raw snapshots and work on resettable copies.

## R Style

When generating R, preserve the same workflow:

- `haven::read_dta()` / `haven::write_dta()` for Stata data and labels;
- `dplyr` joins and mutate/case_when corrections;
- `readxl` for codification returns;
- `writexl` or `openxlsx` for anomaly exports;
- helper like `export_if_any(data, condition, path, cols)` to mimic Stata's guarded exports;
- one script per section plus an orchestrator.

## Excel Reports

Treat Excel outputs as first-class artifacts.

Use them to:

- document anomalies and counts;
- send cases to field teams or manual coders;
- record unresolved cases;
- convert repeated manual decisions into future deterministic rules;
- validate that corrections are based on evidence.

Report naming should expose the variable and anomaly type, e.g. `Q1_Manquants.xlsx`, `Q2_saut.xlsx`, `Q3_Aut.xls`, `Erreur_Q4_coh.xlsx`.

## Quality Bar

Before finishing:

- identify which rules come from the questionnaire, data, Excel reports, or business reasoning;
- list expected manual inputs if codification or "Autre a preciser" files are absent;
- validate keys before merges (`isid`, duplicates, `_merge` diagnostics);
- describe residual manual decisions;
- avoid overwriting user data or previous unrelated work.

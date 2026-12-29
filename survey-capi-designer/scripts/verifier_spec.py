"""Vérifie une spécification CAPI (JSON) avant sa construction dans Survey Solutions Designer.

    python -I verifier_spec.py spec.json
        [--tronc spec_commun.json ...]   autres spécifications déjà écrites (ids, variables, catégories connus)
        [--source questionnaire.txt]     texte tiré du Word (extraire_word.py)
        [--decisions decisions.md]       journal des décisions (codes non créés et pourquoi)
        [--prefixe QM_ ...]              préfixes des codes du papier couverts par CETTE spécification
        [--debut "[Heading 1] B"] [--fin "[Heading 1] ANNEXE"]   bornes de la partie du texte à couvrir

Format attendu : references/format_specification.md.
Sort avec le code 1 s'il y a au moins une erreur. Les lignes « attention » et « info » ne bloquent pas :
elles sont à lire une par une.
"""
import argparse
import json
import re
import sys
from collections import Counter

KINDS = {"section", "sous_section", "roster", "texte_statique", "variable", "question"}
TYPES = {"texte", "numerique_entier", "numerique_decimal", "choix_unique", "choix_multiple",
         "liste", "date", "horodatage", "gps"}
AFFICHAGES = {"radio", "liste_deroulante", "cases", "ordonne"}
TYPES_VAR = {"entier", "decimal", "booleen", "texte", "date"}
NOM = re.compile(r"^[A-Za-z][A-Za-z0-9]*(_[A-Za-z0-9]+)*$")
EXPR = ("enablement", "expression", "filtre_options")

p = argparse.ArgumentParser()
p.add_argument("spec")
p.add_argument("--tronc", nargs="*", default=[])
p.add_argument("--source")
p.add_argument("--decisions")
p.add_argument("--prefixe", nargs="*", default=[])
p.add_argument("--debut")
p.add_argument("--fin")
a = p.parse_args()
sys.stdout.reconfigure(encoding="utf-8")

err, att, info = [], [], []


def charger(chemin):
    with open(chemin, encoding="utf-8") as f:
        return json.load(f)


d = charger(a.spec)
troncs = [charger(t) for t in a.tronc]
els = d.get("elements", [])
cats_loc = {c["nom"]: c for c in d.get("categories", [])}
cats_ext = {c["nom"]: c for t in troncs for c in t.get("categories", [])}
els_ext = [e for t in troncs for e in t.get("elements", [])]
ids_ext = {e["id"] for e in els_ext}
vars_ext = {e["var"]: e for e in els_ext if e.get("var")}

for n in cats_loc:
    if n in cats_ext:
        err.append(f"catégorie {n} déjà définie dans une autre spécification")
cats = {**cats_ext, **cats_loc}
for c in cats_loc.values():
    codes = [o["code"] for o in c["options"]]
    if len(codes) != len(set(codes)):
        err.append(f"codes dupliqués dans la catégorie {c['nom']}")
    if any(not isinstance(x, int) for x in codes):
        err.append(f"code non entier dans la catégorie {c['nom']}")
    if len(c["nom"]) > 32:
        err.append(f"nom de catégorie de plus de 32 caractères : {c['nom']}")

pos, vars_loc = {}, {}
for i, e in enumerate(els):
    ident = e.get("id", f"#{i}")
    if "id" not in e:
        err.append(f"élément {i} sans id")
    if ident in pos or ident in ids_ext:
        err.append(f"id dupliqué {ident}")
    pos[ident] = i
    k = e.get("kind")
    if k not in KINDS:
        err.append(f"{ident} : kind inconnu {k}")
        continue
    v = e.get("var")
    if k in ("roster", "variable", "question") and not v:
        err.append(f"{ident} : var manquante")
    if v:
        if v in vars_loc or v in vars_ext:
            err.append(f"var dupliquée {v}")
        vars_loc[v] = e
        if len(v) > 32 or not NOM.match(v):
            err.append(f"nom de variable non conforme : {v}")
    par = e.get("parent")
    if k == "section":
        if par is not None:
            err.append(f"{ident} : une section n'a pas de parent")
    elif par in pos:
        if pos[par] >= i:
            err.append(f"{ident} : parent {par} placé après l'enfant")
    elif par not in ids_ext:
        err.append(f"{ident} : parent absent ({par})")
    if k in ("section", "sous_section", "roster") and not e.get("titre"):
        err.append(f"{ident} : titre manquant")
    if k == "texte_statique" and not e.get("texte"):
        err.append(f"{ident} : texte manquant")
    if k == "variable":
        if e.get("type_variable") not in TYPES_VAR:
            err.append(f"{ident} : type_variable inconnu {e.get('type_variable')}")
        if not e.get("expression"):
            err.append(f"{ident} : expression manquante")
    if k == "question":
        t = e.get("type")
        if t not in TYPES:
            err.append(f"{ident} : type inconnu {t}")
            continue
        if not e.get("texte"):
            err.append(f"{ident} : texte manquant")
        cat, opts = e.get("categorie"), e.get("options")
        if t.startswith("choix"):
            if bool(cat) == (opts is not None):
                err.append(f"{ident} : exactement un de options ou categorie")
            if cat and cat not in cats:
                err.append(f"{ident} : catégorie inconnue {cat}")
            codes = [o["code"] for o in (cats[cat]["options"] if cat in cats else opts or [])]
            if len(codes) != len(set(codes)):
                err.append(f"{ident} : codes dupliqués")
            if any(not isinstance(x, int) for x in codes):
                err.append(f"{ident} : code non entier")
        elif cat or opts:
            err.append(f"{ident} : options sur une question qui n'est pas un choix")
        if e.get("max") and t not in ("choix_multiple", "liste"):
            err.append(f"{ident} : max sur une question ni multiple ni liste")
        if e.get("affichage") and e["affichage"] not in AFFICHAGES:
            err.append(f"{ident} : affichage inconnu {e['affichage']}")
        if e.get("masque") and t != "texte":
            err.append(f"{ident} : masque sur une question non texte")
        if e.get("valeurs_speciales") and not t.startswith("numerique"):
            err.append(f"{ident} : valeurs_speciales sur une question non numérique")
        for val in e.get("validations", []):
            if val.get("niveau") not in ("erreur", "avertissement"):
                err.append(f"{ident} : niveau de validation inconnu")
            if not val.get("expression") or not val.get("message"):
                err.append(f"{ident} : validation sans expression ou sans message")
    if not e.get("ligne_source"):
        att.append(f"{ident} : ligne_source manquante")

toutes = {**vars_ext, **vars_loc}
for e in els:
    if e.get("kind") == "roster":
        s = toutes.get(e.get("source_var"))
        if not s:
            err.append(f"{e['id']} : source_var inconnue {e.get('source_var')}")
        elif s.get("type") != "liste":
            err.append(f"{e['id']} : la source {e['source_var']} n'est pas une question liste")

# --- expressions ---------------------------------------------------------------------------
booleens = {v for v, e in toutes.items() if e.get("type_variable") == "booleen"}
multiples = {v for v, e in toutes.items() if e.get("type") == "choix_multiple"}
prefixes = sorted(set(a.prefixe) | {x.split("_")[0] + "_" for x in toutes if "_" in x}, key=len, reverse=True)
jeton = re.compile(r"\b(?:" + "|".join(re.escape(x) for x in prefixes) + r")[A-Za-z0-9_]*") if prefixes else None


def expressions(e):
    for k in EXPR:
        if e.get(k):
            yield k, e[k]
    for n, val in enumerate(e.get("validations", []), 1):
        yield f"validation {n}", val.get("expression", "")


for e in els:
    for ou, x in expressions(e):
        lieu = f"{e['id']}.{ou}"
        if re.search(r"DateTime\.(Now|Today|UtcNow)", x):
            err.append(f"{lieu} : DateTime.Now est refusé par Designer (WB0118) ; prendre une question horodatage")
        if "Regex" in x:
            att.append(f"{lieu} : Regex, compilation non garantie ; préférer un masque de saisie")
        for b in booleens:
            for m in re.finditer(r"\b" + re.escape(b) + r"\b", x):
                if not re.match(r"\s*(==|!=)", x[m.end():]):
                    err.append(f"{lieu} : variable booléenne {b} sans « == true » (bool? ne compile pas)")
        for mm in multiples:
            if re.search(r"\b" + re.escape(mm) + r"\.Length\b", x) and f"IsAnswered({mm})" not in x \
                    and not ou.startswith("validation"):
                att.append(f"{lieu} : {mm}.Length sans IsAnswered({mm}) (choix multiple vide = null)")
        if jeton:
            for t in jeton.findall(x):
                if t not in toutes:
                    err.append(f"{lieu} : variable inconnue {t}")
                elif t in vars_loc and ou in ("enablement", "expression") and pos[vars_loc[t]["id"]] > pos[e["id"]]:
                    info.append(f"{lieu} : cite {t}, défini plus loin")
    for champ in ("texte", "titre", "instruction"):
        for t in re.findall(r"%([A-Za-z][A-Za-z0-9_]*)%", e.get(champ) or ""):
            if t != "rostertitle" and t not in toutes:
                err.append(f"{e['id']}.{champ} : substitution %{t}% vers une variable inconnue")

# --- couverture du papier --------------------------------------------------------------------
if a.source:
    with open(a.source, encoding="utf-8") as f:
        lignes = f.read().split("\n")
    for e in els:
        n = e.get("ligne_source")
        if n and not 1 <= n <= len(lignes):
            err.append(f"{e['id']} : ligne_source {n} hors du texte ({len(lignes)} lignes)")
    i0 = next((i for i, l in enumerate(lignes) if a.debut and l.startswith(a.debut)), 0)
    i1 = next((i for i, l in enumerate(lignes) if a.fin and l.startswith(a.fin) and i > i0), len(lignes))
    partie = "\n".join(lignes[i0:i1])
    dec = ""
    if a.decisions:
        with open(a.decisions, encoding="utf-8") as f:
            dec = f.read()
    if a.prefixe:
        codes = set()
        for px in a.prefixe:
            codes |= set(re.findall(r"\b" + re.escape(px) + r"[A-Z0-9][A-Za-z0-9_]*", partie))
        manq = [c for c in sorted(x.rstrip("_") for x in codes)
                if not any(v == c or v.startswith(c) for v in vars_loc) and c not in dec]
        for c in manq:
            err.append(f"code du papier ni créé ni justifié dans les décisions : {c}")
        print(f"codes du papier : {len(codes)}, non couverts : {len(manq)}")
    norm = lambda s: re.sub(r"\s+", " ", s.replace(" ", " ")).strip()
    src = norm(partie)
    for e in els:
        if e.get("kind") == "question":
            for o in e.get("options") or []:
                if norm(str(o["libelle"])) not in src:
                    info.append(f"modalité absente du papier : {e['var']} « {o['libelle']} »")
            t = e["texte"].split("—", 1)[-1]
            if norm(t) not in src:
                info.append(f"libellé non littéral : {e['var']}")
    for c in cats_loc.values():
        for o in c["options"]:
            if norm(str(o["libelle"])) not in src:
                info.append(f"modalité absente du papier : {c['nom']} « {o['libelle']} »")

# --- bilan -----------------------------------------------------------------------------------
print(f"{len(els)} éléments, {len(cats_loc)} catégories")
print("par nature :", dict(Counter(e.get("kind") for e in els)))
racine = {}
for e in els:
    par = e.get("parent")
    racine[e["id"]] = e["id"] if par is None or par not in racine else racine[par]
print("par bloc de premier niveau :", dict(Counter(racine[e["id"]] for e in els)))
for nom, liste in (("info", info), ("attention", att), ("ERREUR", err)):
    for x in liste:
        print(f"{nom} : {x}")
print(f"{len(err)} erreur(s), {len(att)} attention, {len(info)} info")
if err:
    sys.exit(1)
print("OK")

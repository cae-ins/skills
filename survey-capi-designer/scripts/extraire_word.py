"""Extrait un questionnaire Word en texte balisé par style, pour la rédaction d'une spécification CAPI.

    python -I extraire_word.py <fichier.docx> <sortie.txt>

Chaque paragraphe est préfixé par son style Word entre crochets ; les tableaux sont rendus entre
<TABLE n x m> et </TABLE>, une ligne par rangée, cellules séparées par « | ».
"""
import re
import sys
from collections import Counter

from docx import Document
from docx.table import Table
from docx.text.paragraph import Paragraph


def cellule(c) -> str:
    return " / ".join(t.strip() for t in (p.text for p in c.paragraphs) if t.strip())


def extraire(source: str) -> list[str]:
    d = Document(source)
    out = []
    for el in d.element.body.iterchildren():
        tag = el.tag.split("}")[1]
        if tag == "p":
            par = Paragraph(el, d)
            t = par.text.strip()
            if t:
                out.append(f"[{par.style.name}] {t}")
        elif tag == "tbl":
            tb = Table(el, d)
            out.append(f"<TABLE {len(tb.rows)}x{len(tb.columns)}>")
            for r in tb.rows:
                vus, cells = [], []
                for c in r.cells:
                    if c._tc in vus:
                        continue
                    vus.append(c._tc)
                    cells.append(cellule(c))
                out.append(" | ".join(cells))
            out.append("</TABLE>")
    return out


if __name__ == "__main__":
    lignes = extraire(sys.argv[1])
    open(sys.argv[2], "w", encoding="utf-8").write("\n".join(lignes))
    styles = Counter(re.match(r"\[([^\]]+)\]", l).group(1) if l.startswith("[") else ("TABLE" if l.startswith("<TABLE") else "ligne de tableau" if not l.startswith("</") else "fin")
                     for l in lignes)
    styles.pop("fin", None)
    codes = sorted(set(re.findall(r"\b[A-Z][A-Za-z]{0,4}_[A-Z0-9][A-Za-z0-9_.]*", "\n".join(lignes))))
    sys.stdout.reconfigure(encoding="utf-8")
    print(f"{len(lignes)} lignes, {sum(len(l) for l in lignes)} caractères")
    print("styles :", dict(styles.most_common()))
    print("titres de niveau 1 :", [l[12:70] for l in lignes if l.startswith("[Heading 1]")])
    print(f"{len(codes)} codes distincts, préfixes :", dict(Counter(c.split('_')[0] for c in codes).most_common(8)))

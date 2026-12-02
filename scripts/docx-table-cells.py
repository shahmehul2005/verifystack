"""Read named cells from the tables of a .docx and write them as provenanced facts.

    python scripts/docx-table-cells.py <document.docx> <spec.json> <out.json>

A Word file has no fixed pages, so a value is located by its table and cell instead: the body
table number (0-based, in document order), the cell in A1 form (column letter, 1-based row),
the verbatim cell text, the row label and the column header. The document is identified by
its SHA-256.

The spec lists the cells to read. Each entry names the label it expects in the row's label
column; a label that does not match stops the run, so a shifted row is never read silently.
Nothing is estimated: a cell that is not a number stops the run too.

Spec entry:
    {"id": "coal-q", "path": "quantity", "table": 8, "row": 15, "col": 4,
     "labelCol": 1, "expectLabel": "Quantity used for process", "unit": "t",
     "scale": 1, "caption": "Table 5.3 ...", "section": "Coal (Indian)"}

`scale` multiplies the printed number into `unit` (Lakh kWh to kWh is 100000) and is stated on
the fact, so the conversion is visible.
"""

import hashlib
import json
import re
import sys

import docx
from docx.table import Table


def col_letter(i: int) -> str:
    s = ""
    i += 1
    while i:
        i, r = divmod(i - 1, 26)
        s = chr(65 + r) + s
    return s


def number(text: str) -> float:
    t = text.replace(",", "").strip()
    if not re.fullmatch(r"-?\d+(\.\d+)?", t):
        raise SystemExit(f"Not a number: {text!r}")
    return float(t)


def main() -> None:
    src, spec_path, out_path = sys.argv[1:4]
    with open(src, "rb") as fh:
        digest = hashlib.sha256(fh.read()).hexdigest()
    document = docx.Document(src)
    tables = [Table(c, document) for c in document.element.body.iterchildren() if c.tag.endswith("}tbl")]
    with open(spec_path, encoding="utf-8") as fh:
        spec = json.load(fh)

    facts = []
    for e in spec:
        table = tables[e["table"]]
        cells = [c.text.strip().replace("\n", " ") for c in table.rows[e["row"]].cells]
        header = [c.text.strip().replace("\n", " ") for c in table.rows[e.get("headerRow", 0)].cells]
        label = cells[e["labelCol"]]
        if not re.search(e["expectLabel"], label, re.IGNORECASE):
            raise SystemExit(f'{e["id"]}: expected a row labelled /{e["expectLabel"]}/, found {label!r}')
        printed = cells[e["col"]]
        value = number(printed) * float(e.get("scale", 1))
        facts.append(
            {
                "id": e["id"],
                "field_path": e["path"],
                "value": round(value, 9),
                "unit": e["unit"],
                "printed": printed,
                "scale": e.get("scale", 1),
                "documentSha256": digest,
                "table": e["table"],
                "caption": e.get("caption", ""),
                "section": e.get("section", ""),
                "cellRef": f'{col_letter(e["col"])}{e["row"] + 1}',
                "rowLabel": label,
                "columnHeader": header[e["col"]] if e["col"] < len(header) else "",
                "role": e.get("role", "main"),
            }
        )
    with open(out_path, "w", encoding="utf-8") as fh:
        json.dump({"document": src, "sha256": digest, "facts": facts}, fh, indent=2)
    print(f"{len(facts)} cells read from {src}")


if __name__ == "__main__":
    main()

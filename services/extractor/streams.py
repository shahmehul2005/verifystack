"""Rules_Mapper: deterministic mapping of labels to calendar streams.

The Rules_Mapper is the first stage of mapping (Requirement 9). It decides, with
fixed rules and no model, which ``BEEPATSectorStream`` a header or row label
belongs to. Labels it cannot place are left for the Mapper_Agent.

Rules, in order:

1. The label is normalized (NFKC, lowercase, trailing unit removed, punctuation
   turned into single spaces).
2. A label equal to a stream key (underscores read as spaces) maps by rule ``key``.
   The calendar template uses this path.
3. Each stream phrase is tested with word boundaries, so ``coal`` never matches
   inside ``charcoal`` and ``afr`` never matches inside ``after`` (Requirement 9.1).
4. A phrase is dropped when a longer phrase of another stream overlaps it, so
   ``imported coal`` beats ``coal``. Within a fuel family a kind token selects the
   stream: ``gcv`` or ``calorific`` the gcv stream; ``opening``, ``receipt`` /
   ``purchase``, ``transfer out`` / ``sold``, ``closing`` the stock streams; no
   token the quantity stream. A label with no token takes a stock kind named by the
   title ("Imported coal receipts"). Two kinds, or a bare ``stock`` / ``balance``,
   leave a fuel label ``ambiguous``: receipts and stock never land in consumption.
5. When no family phrase matches, generic phrases (``gcv``, ``consumption``,
   ``opening``, ``receipt``, ``generation``, ...) give candidates across several
   families.
6. One candidate left is ``mapped`` by rule ``phrase``. Several candidates are
   resolved by the sheet title: when the title names families and exactly one
   candidate lies in them, the label is ``mapped`` by rule ``title``
   (Requirement 9.2). Otherwise the label is ``ambiguous`` and stays unmapped
   (Requirement 9.5).

``match_label`` never raises. ``standard_unit`` values come from
``units.STANDARD_UNIT``, which is copied from ``CEMENT_STREAMS`` in
``backend/domain/calendar/streams.ts``.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass
from typing import Literal

from .models import BEEPATSectorStream
from .units import STANDARD_UNIT, unit_from_label

__all__ = [
    "STREAMS",
    "STREAM_BY_KEY",
    "MapResult",
    "StreamSpec",
    "match_label",
]

_S = BEEPATSectorStream

Kind = Literal[
    "quantity",
    "gcv",
    "opening_stock",
    "receipts",
    "transfer_out",
    "closing_stock",
    "production",
    "generation",
    "emission",
]


@dataclass(frozen=True)
class StreamSpec:
    """One calendar stream with the phrases that name it."""

    key: BEEPATSectorStream
    standard_unit: str  # equal to the TypeScript standardUnit
    family: str  # "coal", "petcoke", "cpp", ...
    kind: Kind
    phrases: tuple[str, ...]


@dataclass(frozen=True)
class MapResult:
    status: Literal["mapped", "ambiguous", "none"]
    stream: BEEPATSectorStream | None = None
    rule: Literal["key", "phrase", "title"] | None = None


_NONE = MapResult("none")
_AMBIGUOUS = MapResult("ambiguous")


# ---------------------------------------------------------------------------
# Stream table
# ---------------------------------------------------------------------------


def _spec(
    key: BEEPATSectorStream, family: str, kind: Kind, phrases: tuple[str, ...]
) -> StreamSpec:
    return StreamSpec(key, STANDARD_UNIT[key], family, kind, phrases)


def _fuel(
    family: str,
    quantity: BEEPATSectorStream,
    gcv: BEEPATSectorStream,
    phrases: tuple[str, ...],
) -> tuple[StreamSpec, StreamSpec]:
    """A fuel family: a quantity stream and a gcv stream that share phrases."""
    return (
        _spec(quantity, family, "quantity", phrases),
        _spec(gcv, family, "gcv", phrases),
    )


def _stock(
    family: str,
    opening: BEEPATSectorStream,
    receipts: BEEPATSectorStream,
    transfer_out: BEEPATSectorStream,
    closing: BEEPATSectorStream,
) -> tuple[StreamSpec, ...]:
    """The stock streams of a fuel family. They carry no phrases of their own: a label
    names the family by the fuel's phrases and the stock figure by a kind token."""
    return (
        _spec(opening, family, "opening_stock", ()),
        _spec(receipts, family, "receipts", ()),
        _spec(transfer_out, family, "transfer_out", ()),
        _spec(closing, family, "closing_stock", ()),
    )


STREAMS: tuple[StreamSpec, ...] = (
    # Production
    _spec(
        _S.EQUIVALENT_PRODUCT,
        "equivalent_product",
        "production",
        (
            "equivalent product",
            "total equivalent product",
            "equivalent cement",
            "equivalent cement production",
            "cement equivalent",
        ),
    ),
    _spec(
        _S.CLINKER_PRODUCTION,
        "clinker",
        "production",
        ("clinker", "clinker production", "clinker produced"),
    ),
    _spec(
        _S.OPC_PRODUCTION,
        "opc",
        "production",
        ("opc", "ordinary portland cement"),
    ),
    _spec(
        _S.PPC_PRODUCTION,
        "ppc",
        "production",
        ("ppc", "portland pozzolana cement", "pozzolana cement"),
    ),
    _spec(
        _S.PSC_PRODUCTION,
        "psc",
        "production",
        (
            "psc",
            "pcc",
            "portland slag cement",
            "slag cement",
            "composite cement",
            "portland composite cement",
        ),
    ),
    # Solid fuels
    *_fuel(
        "coal",
        _S.COAL_QUANTITY,
        _S.COAL_GCV,
        ("coal", "indian coal", "domestic coal", "indigenous coal"),
    ),
    *_fuel(
        "petcoke",
        _S.PETCOKE_QUANTITY,
        _S.PETCOKE_GCV,
        ("petcoke", "pet coke", "petroleum coke"),
    ),
    *_fuel(
        "imported_coal",
        _S.IMPORTED_COAL_QUANTITY,
        _S.IMPORTED_COAL_GCV,
        ("imported coal", "import coal", "coal imported", "coal import"),
    ),
    *_fuel(
        "biomass_afr",
        _S.BIOMASS_AFR_QUANTITY,
        _S.BIOMASS_AFR_GCV,
        (
            "biomass",
            "afr",
            "alternative fuel",
            "alternative fuels",
            "alternate fuel",
            "alternate fuels",
            "rdf",
            "refuse derived fuel",
            "tyre chips",
        ),
    ),
    # Liquid fuels
    *_fuel("fo", _S.FO_QUANTITY, _S.FO_GCV, ("furnace oil", "fo")),
    *_fuel(
        "hsd",
        _S.HSD_QUANTITY,
        _S.HSD_GCV,
        ("high speed diesel", "hsd", "diesel"),
    ),
    # Gaseous fuels
    *_fuel(
        "natural_gas",
        _S.NATURAL_GAS_QUANTITY,
        _S.NATURAL_GAS_GCV,
        ("natural gas", "png", "lng"),
    ),
    # Electricity
    _spec(
        _S.GRID_ELECTRICITY,
        "grid",
        "quantity",
        (
            "grid electricity",
            "grid power",
            "grid import",
            "grid purchase",
            "purchased power",
            "purchased electricity",
            "power purchased",
            "electricity purchased",
            "discom",
        ),
    ),
    _spec(
        _S.CPP_GENERATION,
        "cpp",
        "generation",
        (
            "cpp",
            "cpp generation",
            "captive power",
            "captive power plant",
            "captive power generation",
        ),
    ),
    _spec(
        _S.WHRS_GENERATION,
        "whrs",
        "generation",
        ("whrs", "whr", "waste heat recovery", "waste heat recovery system"),
    ),
    _spec(
        _S.POWER_EXPORT,
        "export",
        "quantity",
        (
            "power export",
            "power exported",
            "exported power",
            "electricity export",
            "electricity exported",
            "export to grid",
            "exported to grid",
        ),
    ),
    # Process emissions
    _spec(
        _S.CALCINATION_CO2,
        "calcination",
        "emission",
        (
            "calcination co2",
            "clinker calcination",
            "calcination emissions",
            "calcination emission",
        ),
    ),
    _spec(
        _S.RAW_MEAL_CALCINATION,
        "raw_meal",
        "emission",
        (
            "raw meal calcination",
            "raw meal carbonate",
            "raw meal carbonate calcination",
            "raw meal co2",
        ),
    ),
    # Fuel stock movement. Last, so each family's phrases come from its quantity stream.
    *_stock(
        "coal",
        _S.COAL_OPENING_STOCK,
        _S.COAL_RECEIPTS,
        _S.COAL_TRANSFER_OUT,
        _S.COAL_CLOSING_STOCK,
    ),
    *_stock(
        "imported_coal",
        _S.IMPORTED_COAL_OPENING_STOCK,
        _S.IMPORTED_COAL_RECEIPTS,
        _S.IMPORTED_COAL_TRANSFER_OUT,
        _S.IMPORTED_COAL_CLOSING_STOCK,
    ),
    *_stock(
        "petcoke",
        _S.PETCOKE_OPENING_STOCK,
        _S.PETCOKE_RECEIPTS,
        _S.PETCOKE_TRANSFER_OUT,
        _S.PETCOKE_CLOSING_STOCK,
    ),
)

STREAM_BY_KEY: dict[BEEPATSectorStream, StreamSpec] = {s.key: s for s in STREAMS}

_FUEL_QUANTITY_KEYS = (
    _S.COAL_QUANTITY,
    _S.PETCOKE_QUANTITY,
    _S.IMPORTED_COAL_QUANTITY,
    _S.BIOMASS_AFR_QUANTITY,
    _S.FO_QUANTITY,
    _S.HSD_QUANTITY,
    _S.NATURAL_GAS_QUANTITY,
)
_GCV_KEYS = (
    _S.COAL_GCV,
    _S.PETCOKE_GCV,
    _S.IMPORTED_COAL_GCV,
    _S.BIOMASS_AFR_GCV,
    _S.FO_GCV,
    _S.HSD_GCV,
    _S.NATURAL_GAS_GCV,
)

# Weak phrases that name a kind of figure but no fuel. They apply only when no
# family phrase matches, and usually leave several candidates for the title step.
_GENERIC: tuple[tuple[tuple[str, ...], tuple[BEEPATSectorStream, ...]], ...] = (
    (("quantity", "qty", "consumption", "consumed", "usage"), _FUEL_QUANTITY_KEYS),
    (("gcv", "gross calorific value", "calorific value", "calorific"), _GCV_KEYS),
    (
        ("generation", "gross generation", "power generation"),
        (_S.CPP_GENERATION, _S.WHRS_GENERATION),
    ),
    (
        ("production", "produced"),
        (
            _S.EQUIVALENT_PRODUCT,
            _S.CLINKER_PRODUCTION,
            _S.OPC_PRODUCTION,
            _S.PPC_PRODUCTION,
            _S.PSC_PRODUCTION,
        ),
    ),
    (
        ("calcination", "calcination co2"),
        (_S.CALCINATION_CO2, _S.RAW_MEAL_CALCINATION),
    ),
    # Stock movement columns of a fuel register ("Opening", "Receipt", ...).
    (
        ("opening stock", "opening balance", "opening"),
        (_S.COAL_OPENING_STOCK, _S.IMPORTED_COAL_OPENING_STOCK, _S.PETCOKE_OPENING_STOCK),
    ),
    (
        ("receipt", "receipts", "received", "purchase", "purchases", "purchased"),
        (_S.COAL_RECEIPTS, _S.IMPORTED_COAL_RECEIPTS, _S.PETCOKE_RECEIPTS),
    ),
    (
        ("transfer out", "transferred out", "moved out", "sold"),
        (_S.COAL_TRANSFER_OUT, _S.IMPORTED_COAL_TRANSFER_OUT, _S.PETCOKE_TRANSFER_OUT),
    ),
    (
        ("closing stock", "closing balance", "closing"),
        (_S.COAL_CLOSING_STOCK, _S.IMPORTED_COAL_CLOSING_STOCK, _S.PETCOKE_CLOSING_STOCK),
    ),
)

# Tokens that say which figure of a fuel a label holds. ``gcv`` and ``calorific``
# (``_GCV_TOKEN``) come first: "GCV as received" is a GCV, not a receipt.
_KIND_TOKENS: tuple[tuple[Kind, tuple[str, ...]], ...] = (
    ("opening_stock", ("opening stock", "opening balance", "opening")),
    ("closing_stock", ("closing stock", "closing balance", "closing")),
    (
        "receipts",
        (
            "receipt",
            "receipts",
            "received",
            "purchase",
            "purchases",
            "purchased",
            "inward",
            "arrival",
            "arrivals",
            "transfer in",
            "transferred in",
        ),
    ),
    (
        "transfer_out",
        (
            "transfer out",
            "transferred out",
            "moved out",
            "sold",
            "sale",
            "sales",
            "outward",
            "dispatch",
            "dispatched",
        ),
    ),
    ("quantity", ("consumption", "consumed", "usage", "burnt", "burned", "fired")),
)
# Words that name a stock figure without saying which one ("Coal stock"). A label
# with one of these and no kind token is not mapped by rule.
_UNCLEAR_STOCK_TOKENS = ("stock", "stocks", "inventory", "balance", "transfer", "transferred")
_STOCK_KINDS = frozenset({"opening_stock", "receipts", "transfer_out", "closing_stock"})


# ---------------------------------------------------------------------------
# Matching
# ---------------------------------------------------------------------------

# Unicode-aware "letter or digit" class: \w without the underscore.
_ALNUM = r"[^\W_]"
_NON_ALNUM_RUN = re.compile(r"[\W_]+")
_GCV_TOKEN = re.compile(rf"(?<!{_ALNUM})(?:gcv|calorific)(?!{_ALNUM})")


def _normalize(text: str) -> str:
    s = unicodedata.normalize("NFKC", text)
    s, _unit = unit_from_label(s)
    return _NON_ALNUM_RUN.sub(" ", s.lower()).strip()


def _phrase_regex(phrase: str) -> re.Pattern[str]:
    body = r"\s+".join(re.escape(part) for part in phrase.split())
    return re.compile(rf"(?<!{_ALNUM}){body}(?!{_ALNUM})")


@dataclass(frozen=True)
class _Rule:
    spec: StreamSpec
    phrase: str
    pattern: re.Pattern[str]


def _build_rules() -> tuple[tuple[_Rule, ...], tuple[_Rule, ...]]:
    specific = tuple(
        _Rule(spec, p, _phrase_regex(p)) for spec in STREAMS for p in spec.phrases
    )
    generic = tuple(
        _Rule(STREAM_BY_KEY[key], p, _phrase_regex(p))
        for phrases, keys in _GENERIC
        for p in phrases
        for key in keys
    )
    return specific, generic


_SPECIFIC_RULES, _GENERIC_RULES = _build_rules()
_KIND_PATTERNS: tuple[tuple[Kind, tuple[re.Pattern[str], ...]], ...] = tuple(
    (kind, tuple(_phrase_regex(p) for p in phrases)) for kind, phrases in _KIND_TOKENS
)
_UNCLEAR_STOCK_PATTERNS = tuple(_phrase_regex(p) for p in _UNCLEAR_STOCK_TOKENS)
# Fuel families (those with a gcv stream): {kind: spec}. A fuel label selects one kind.
_FUEL_FAMILY_KINDS: dict[str, dict[str, StreamSpec]] = {}
for _fam in {s.family for s in STREAMS if s.kind == "gcv"}:
    _FUEL_FAMILY_KINDS[_fam] = {s.kind: s for s in STREAMS if s.family == _fam}
_UNCLEAR = "unclear"
_KEY_TEXT: dict[str, BEEPATSectorStream] = {
    s.key.value.replace("_", " "): s.key for s in STREAMS
}


@dataclass(frozen=True)
class _Hit:
    spec: StreamSpec
    phrase: str
    start: int
    end: int


def _hits(text: str, rules: tuple[_Rule, ...]) -> list[_Hit]:
    """Every phrase match in ``text`` that no longer, overlapping phrase beats."""
    found = [
        _Hit(r.spec, r.phrase, m.start(), m.end())
        for r in rules
        for m in r.pattern.finditer(text)
    ]
    return [
        h
        for h in found
        if not any(
            o is not h
            and o.start < h.end
            and h.start < o.end
            and len(o.phrase) > len(h.phrase)
            for o in found
        )
    ]


def _kind_of(text: str) -> str | None:
    """The fuel figure ``text`` names: a ``Kind``, ``_UNCLEAR``, or ``None`` for no token.

    Two different kind tokens ("received and consumed") or a bare stock word
    ("Coal stock") are ``_UNCLEAR``.
    """
    if _GCV_TOKEN.search(text) is not None:
        return "gcv"
    found = {kind for kind, pats in _KIND_PATTERNS if any(p.search(text) for p in pats)}
    if len(found) == 1:
        return found.pop()
    if found or any(p.search(text) for p in _UNCLEAR_STOCK_PATTERNS):
        return _UNCLEAR
    return None


def _wanted_kind(text: str, title: str) -> str | None:
    """The kind a fuel label selects. A label with no token takes a stock kind from the
    title ("Imported coal receipts"), else quantity. ``None`` selects no fuel stream."""
    kind = _kind_of(text)
    if kind == _UNCLEAR:
        return None
    if kind is not None:
        return kind
    title_kind = _kind_of(_normalize(title)) if isinstance(title, str) and title else None
    return title_kind if title_kind in _STOCK_KINDS else "quantity"


def _select_kind(specs: list[StreamSpec], wanted: str | None) -> list[StreamSpec]:
    """Replace each fuel stream by its family's stream of the ``wanted`` kind.

    A fuel family without that kind (biomass has no stock streams) drops out. Streams
    outside the fuel families are kept as they are.
    """
    out: list[StreamSpec] = []
    for s in specs:
        kinds = _FUEL_FAMILY_KINDS.get(s.family)
        if kinds is None:
            out.append(s)
        elif wanted is not None and wanted in kinds:
            out.append(kinds[wanted])
    return _unique(out)


def _unique(specs: list[StreamSpec]) -> list[StreamSpec]:
    seen: dict[BEEPATSectorStream, StreamSpec] = {}
    for s in specs:
        seen.setdefault(s.key, s)
    return list(seen.values())


def _title_families(title: str) -> set[str]:
    text = _normalize(title)
    if not text:
        return set()
    return {h.spec.family for h in _hits(text, _SPECIFIC_RULES)}


def match_label(label: str, title: str = "") -> MapResult:
    """Map ``label`` to a stream using word-boundary rules and the sheet ``title``.

    Returns ``mapped`` with the stream, ``ambiguous`` when several streams match and
    the title does not choose one, or ``none``. Never raises.
    """
    try:
        return _match_label(label, title)
    except Exception:  # the mapper is a best-effort stage; any failure leaves the label unmapped
        return _NONE


def _match_label(label: str, title: str) -> MapResult:
    if not isinstance(label, str):
        return _NONE
    text = _normalize(label)
    if not text:
        return _NONE

    key = _KEY_TEXT.get(text)
    if key is not None:
        return MapResult("mapped", key, "key")

    hits = _hits(text, _SPECIFIC_RULES) or _hits(text, _GENERIC_RULES)
    if not hits:
        return _NONE
    candidates = _select_kind(_unique([h.spec for h in hits]), _wanted_kind(text, title))
    if not candidates:
        # A fuel is named but not which of its figures ("Coal stock", "HSD receipts").
        return _AMBIGUOUS
    if len(candidates) == 1:
        return MapResult("mapped", candidates[0].key, "phrase")

    families = _title_families(title) if isinstance(title, str) else set()
    in_title = [c for c in candidates if c.family in families]
    if len(in_title) == 1:
        return MapResult("mapped", in_title[0].key, "title")
    return _AMBIGUOUS

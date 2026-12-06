"""Wider spreadsheet layouts: the rules read more shapes, and a model proposes the
layout of a sheet the rules cannot read.

The Layout_Agent returns a header row and column letters only. Every value in these
tests is checked against the cell it came from, so a model answer never becomes a
number.
"""

from __future__ import annotations

import asyncio
import io
from datetime import datetime
from typing import Any

import openpyxl
import pytest

from services.extractor.config import get_settings
from services.extractor.dates import parse_fy_label
from services.extractor.models import BEEPATSectorStream as S
from services.extractor.models import CalendarParams
from services.extractor.pipeline import (
    LLM_CONFIDENCE_CAP,
    LLM_LAYOUT_REASON,
    LayoutNotRecognized,
    PipelineDeps,
    Upload,
    extract_calendar,
)
from services.extractor.tabular import TabularContext, detect_tables, parse_tables, plan_from_proposal
from services.extractor.workbook import load_workbook_bytes

from .conftest import FixedModelProvider, ModelScript, make_function_model

FY = "FY2023-24"


def _xlsx(rows: list[list[Any]], start_row: int = 1, title: str = "Sheet") -> bytes:
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = title
    for i, row in enumerate(rows):
        for j, value in enumerate(row, start=1):
            if value is not None:
                ws.cell(row=start_row + i, column=j, value=value)
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def _tables(data: bytes):
    wb = load_workbook_bytes(data, "xlsx")
    shapes = [s for sheet in wb.sheets for s in detect_tables(sheet)]
    return wb, shapes, parse_tables(wb, shapes, TabularContext(parse_fy_label(FY)))


def _cells(result, stream: S) -> dict[str, Any]:
    (label,) = [m for m in result.mapped if m.stream == stream]
    return {c.cell: c for c in label.cells}


# ---------------------------------------------------------------------------
# Rules
# ---------------------------------------------------------------------------


def test_header_below_row_60_is_found() -> None:
    data = _xlsx(
        [
            ["Date", "Coal consumption (t)", "Clinker production (t)"],
            [datetime(2023, 4, 1), 50, 1000],
            [datetime(2023, 4, 2), 60, 1100],
        ],
        start_row=75,
    )
    _, shapes, result = _tables(data)
    assert [s.header_rows[-1] for s in shapes] == [75]
    assert {c: v.raw for c, v in _cells(result, S.COAL_QUANTITY).items()} == {"B76": 50, "B77": 60}


def test_next_header_candidate_is_tried_when_the_best_has_no_layout() -> None:
    # Row 1 names three streams but has no period, so no layout fits it. Row 3 does.
    data = _xlsx(
        [
            ["Coal", "Petcoke", "Clinker"],
            [],
            ["Date", "Petcoke (t)", "Clinker (t)"],
            [datetime(2023, 4, 1), 7, 900],
            [datetime(2023, 4, 2), 8, 950],
        ]
    )
    _, shapes, result = _tables(data)
    assert [(s.layout, s.header_rows[-1]) for s in shapes] == [("periods_in_rows", 3)]
    assert {c: v.raw for c, v in _cells(result, S.PETCOKE_QUANTITY).items()} == {"B4": 7, "B5": 8}


def test_units_in_their_own_row_under_the_header_are_the_column_units() -> None:
    data = _xlsx(
        [
            ["Date", "Coal consumption", "Grid electricity"],
            ["UoM", "MT", "kWh"],
            [datetime(2023, 4, 1), 50, 12000],
        ]
    )
    _, _, result = _tables(data)
    assert _cells(result, S.COAL_QUANTITY)["B3"].unit == "MT"
    assert _cells(result, S.GRID_ELECTRICITY)["C3"].unit == "kWh"


def test_stock_columns_of_a_fuel_register_map_to_stock_streams() -> None:
    data = _xlsx(
        [
            ["Month", "Coal opening stock (t)", "Coal receipts (t)", "Coal consumption (t)", "Coal closing stock (t)"],
            ["Apr-23", 1000, 500, 480, 1020],
            ["May-23", 1020, 450, 470, 1000],
        ]
    )
    _, _, result = _tables(data)
    assert {m.stream for m in result.mapped} == {
        S.COAL_OPENING_STOCK,
        S.COAL_RECEIPTS,
        S.COAL_QUANTITY,
        S.COAL_CLOSING_STOCK,
    }
    assert {c: v.raw for c, v in _cells(result, S.COAL_RECEIPTS).items()} == {"C2": 500, "C3": 450}


# ---------------------------------------------------------------------------
# plan_from_proposal
# ---------------------------------------------------------------------------

# "Posting" is no period heading the rules know, so the rules cannot read this sheet.
_UNREADABLE = [
    ["Posting", "Kiln coal (t)", "Clinker (t)"],
    [datetime(2023, 4, 1), 50, 1000],
    [datetime(2023, 4, 2), 60, 1100],
]


def test_rules_cannot_read_the_unreadable_fixture() -> None:
    _, shapes, _ = _tables(_xlsx(_UNREADABLE))
    assert shapes == []


def test_a_fitting_proposal_becomes_a_table() -> None:
    sheet = load_workbook_bytes(_xlsx(_UNREADABLE), "xlsx").sheets[0]
    shape = plan_from_proposal(sheet, 1, "periods_in_rows", period_column="A")
    assert shape is not None and shape.layout == "periods_in_rows"


@pytest.mark.parametrize(
    ("row", "layout", "cols"),
    [
        (99, "periods_in_rows", {"period_column": "A"}),  # no such row
        (1, "periods_in_rows", {"period_column": "Z"}),  # no header in Z
        (1, "periods_in_rows", {"period_column": "1"}),  # not column letters
        (1, "long", {"period_column": "A", "stream_column": "A", "value_column": "B"}),  # one column, two roles
        (1, "periods_in_columns", {"label_column": "A"}),  # no period headings
    ],
)
def test_a_proposal_that_does_not_fit_the_sheet_is_dropped(row, layout, cols) -> None:
    sheet = load_workbook_bytes(_xlsx(_UNREADABLE), "xlsx").sheets[0]
    assert plan_from_proposal(sheet, row, layout, **cols) is None


# ---------------------------------------------------------------------------
# Pipeline fallback
# ---------------------------------------------------------------------------


def _run(data: bytes, script: ModelScript) -> Any:
    deps = PipelineDeps(get_settings(), FixedModelProvider(make_function_model(script)))
    req = CalendarParams(compliance_year=FY)
    return asyncio.run(extract_calendar(Upload("log.xlsx", data), req, deps))


def _answer(**table: Any):
    def handler(messages, info):
        return {"tables": [{"sheet": "Sheet", "reason": "date column A", **table}]}

    return handler


def test_model_layout_reads_values_from_cells_and_flags_them() -> None:
    script = ModelScript(handler=_answer(header_row=1, layout="periods_in_rows", period_column="A"))
    resp = _run(_xlsx(_UNREADABLE), script)

    assert len(script.calls) == 1
    prompt = str(script.calls[0][0])
    assert "Posting" in prompt and "1: A: Posting" in prompt
    by = {(r.stream_key, r.provenance.cell): r for r in resp.readings}
    assert {k: r.value for k, r in by.items()} == {
        (S.COAL_QUANTITY, "B2"): 50.0,
        (S.COAL_QUANTITY, "B3"): 60.0,
        (S.CLINKER_PRODUCTION, "C2"): 1000.0,
        (S.CLINKER_PRODUCTION, "C3"): 1100.0,
    }
    for r in resp.readings:
        assert LLM_LAYOUT_REASON in r.review_reasons
        assert r.needs_review
        assert r.confidence <= LLM_CONFIDENCE_CAP
    assert any(w.code == "llm_layout" for w in resp.warnings)


def test_a_model_layout_that_does_not_fit_still_fails_as_layout_not_recognized() -> None:
    script = ModelScript(handler=_answer(header_row=99, layout="periods_in_rows", period_column="A"))
    with pytest.raises(LayoutNotRecognized):
        _run(_xlsx(_UNREADABLE), script)
    assert len(script.calls) == 1


def test_a_model_that_finds_no_table_fails_as_layout_not_recognized() -> None:
    script = ModelScript()  # default: an empty table list
    with pytest.raises(LayoutNotRecognized):
        _run(_xlsx(_UNREADABLE), script)


def test_without_a_model_key_the_request_fails_as_layout_not_recognized() -> None:
    class NoKey:
        def get(self):
            from services.extractor.agents import ModelNotConfigured

            raise ModelNotConfigured("GEMINI_API_KEY")

    deps = PipelineDeps(get_settings(), NoKey())
    with pytest.raises(LayoutNotRecognized):
        asyncio.run(extract_calendar(Upload("log.xlsx", _xlsx(_UNREADABLE)), CalendarParams(compliance_year=FY), deps))

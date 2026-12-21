import io
import pdfplumber
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

from app.utils.pages import parse_page_range


def _clean_cell(val: object) -> str:
    if val is None:
        return ""
    return " ".join(str(val).splitlines()).strip()


def _style_table_rows(ws, start_row: int, rows: list[list[str]], has_header: bool = True) -> int:
    header_fill = PatternFill(start_color="E8F0FE", end_color="E8F0FE", fill_type="solid")
    header_font = Font(bold=True, color="1E293B")
    body_align = Alignment(vertical="top", wrap_text=True)

    current_row = start_row
    for r_idx, row in enumerate(rows):
        for c_idx, value in enumerate(row, start=1):
            cell = ws.cell(row=current_row, column=c_idx, value=value)
            cell.alignment = body_align
            if has_header and r_idx == 0:
                cell.font = header_font
                cell.fill = header_fill
        current_row += 1
    return current_row


def _autofit_columns(ws) -> None:
    for col in ws.columns:
        max_len = 0
        col_letter = get_column_letter(col[0].column)
        for cell in col:
            text = str(cell.value or "")
            max_len = max(max_len, min(len(text), 48))
        ws.column_dimensions[col_letter].width = max(12, max_len + 4)


def convert_pdf_to_excel(
    pdf_bytes: bytes,
    stem: str,
    mode: str = "per_page",
    page_range: str | None = None,
) -> tuple[bytes, str, str, dict]:
    """
    Extract tables (or text lines fallback) from PDF into an Excel (.xlsx) workbook.
    mode: 'per_page' | 'single_sheet' | 'tables_only'
    """
    valid_modes = {"per_page", "single_sheet", "tables_only"}
    if mode not in valid_modes:
        mode = "per_page"

    wb = Workbook()
    # Remove default sheet after populating
    default_ws = wb.active

    tables_found = 0
    pages_with_fallback = 0

    with pdfplumber.open(io.BytesIO(pdf_bytes)) as pdf:
        total_pages = len(pdf.pages)
        indices = parse_page_range(page_range, total_pages)

        if mode == "single_sheet":
            ws = wb.create_sheet(title="Extracted Data")
            row_cursor = 1
            for idx in indices:
                page = pdf.pages[idx]
                raw_tables = page.extract_tables() or []
                if raw_tables:
                    for table in raw_tables:
                        cleaned = [[_clean_cell(c) for c in row] for row in table if any(row)]
                        if not cleaned:
                            continue
                        tables_found += 1
                        ws.cell(row=row_cursor, column=1, value=f"Page {idx + 1} - Table {tables_found}").font = Font(
                            bold=True, color="2563EB"
                        )
                        row_cursor += 1
                        row_cursor = _style_table_rows(ws, row_cursor, cleaned, has_header=True)
                        row_cursor += 1
                else:
                    text = page.extract_text() or ""
                    lines = [[line.strip()] for line in text.splitlines() if line.strip()]
                    if lines:
                        pages_with_fallback += 1
                        ws.cell(row=row_cursor, column=1, value=f"Page {idx + 1} (Text)").font = Font(
                            bold=True, color="64748B"
                        )
                        row_cursor += 1
                        row_cursor = _style_table_rows(ws, row_cursor, lines, has_header=False)
                        row_cursor += 1
            _autofit_columns(ws)

        elif mode == "tables_only":
            for idx in indices:
                page = pdf.pages[idx]
                raw_tables = page.extract_tables() or []
                for table in raw_tables:
                    cleaned = [[_clean_cell(c) for c in row] for row in table if any(row)]
                    if not cleaned:
                        continue
                    tables_found += 1
                    ws = wb.create_sheet(title=f"Table {tables_found}"[:31])
                    _style_table_rows(ws, 1, cleaned, has_header=True)
                    _autofit_columns(ws)

            if tables_found == 0:
                ws = wb.create_sheet(title="Text Fallback")
                row_cursor = 1
                for idx in indices:
                    text = pdf.pages[idx].extract_text() or ""
                    lines = [[line.strip()] for line in text.splitlines() if line.strip()]
                    if lines:
                        pages_with_fallback += 1
                        row_cursor = _style_table_rows(ws, row_cursor, lines, has_header=False)
                _autofit_columns(ws)

        else:  # per_page
            for idx in indices:
                page = pdf.pages[idx]
                ws = wb.create_sheet(title=f"Page {idx + 1}"[:31])
                row_cursor = 1
                raw_tables = page.extract_tables() or []
                if raw_tables:
                    for t_idx, table in enumerate(raw_tables, start=1):
                        cleaned = [[_clean_cell(c) for c in row] for row in table if any(row)]
                        if not cleaned:
                            continue
                        tables_found += 1
                        if len(raw_tables) > 1:
                            ws.cell(row=row_cursor, column=1, value=f"Table {t_idx}").font = Font(
                                bold=True, color="2563EB"
                            )
                            row_cursor += 1
                        row_cursor = _style_table_rows(ws, row_cursor, cleaned, has_header=True)
                        row_cursor += 1
                else:
                    text = page.extract_text() or ""
                    lines = [[line.strip()] for line in text.splitlines() if line.strip()]
                    if lines:
                        pages_with_fallback += 1
                        _style_table_rows(ws, 1, lines, has_header=False)
                _autofit_columns(ws)

    if len(wb.sheetnames) > 1 and default_ws is not None:
        wb.remove(default_ws)

    out_buf = io.BytesIO()
    wb.save(out_buf)

    summary = {
        "pages_converted": len(indices),
        "total_pages": total_pages,
        "tables_found": tables_found,
        "sheets_created": len(wb.sheetnames),
        "fallback_text_pages": pages_with_fallback,
        "mode": mode,
    }
    return (
        out_buf.getvalue(),
        f"{stem}.xlsx",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        summary,
    )

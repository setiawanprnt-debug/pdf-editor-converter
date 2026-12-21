import os
import tempfile
import fitz  # PyMuPDF
from docx import Document
from docx.shared import Inches
from pdf2docx import Converter

from app.utils.pages import parse_page_range


def _fallback_fitz_to_docx(pdf_path: str, docx_path: str, indices: list[int]) -> None:
    """Fallback converter using PyMuPDF text & image extraction when pdf2docx fails."""
    pdf_doc = fitz.open(pdf_path)
    word_doc = Document()
    try:
        for i, page_idx in enumerate(indices):
            if i > 0:
                word_doc.add_page_break()
            page = pdf_doc.load_page(page_idx)
            blocks = page.get_text("blocks")
            blocks.sort(key=lambda b: (round(b[1], 1), round(b[0], 1)))
            for block in blocks:
                if block[6] == 0:  # text block
                    text = block[4].strip()
                    if text:
                        word_doc.add_paragraph(text)
                elif block[6] == 1:  # image block
                    pix = page.get_pixmap(clip=fitz.Rect(block[:4]), dpi=150)
                    img_fd, img_path = tempfile.mkstemp(suffix=".png")
                    os.close(img_fd)
                    try:
                        pix.save(img_path)
                        width_in = min(6.0, max(1.0, (block[2] - block[0]) / 72.0))
                        word_doc.add_picture(img_path, width=Inches(width_in))
                    finally:
                        if os.path.exists(img_path):
                            os.remove(img_path)
        word_doc.save(docx_path)
    finally:
        pdf_doc.close()


def convert_pdf_to_word(
    pdf_bytes: bytes,
    stem: str,
    page_range: str | None = None,
) -> tuple[bytes, str, str, dict]:
    """
    Convert selected PDF pages into a Word (.docx) document.
    Returns (docx_bytes, filename, media_type, summary_dict).
    """
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    try:
        total_pages = len(doc)
        indices = parse_page_range(page_range, total_pages)
    finally:
        doc.close()

    with tempfile.TemporaryDirectory() as tmpdir:
        pdf_path = os.path.join(tmpdir, "input.pdf")
        docx_path = os.path.join(tmpdir, f"{stem}.docx")
        with open(pdf_path, "wb") as f:
            f.write(pdf_bytes)

        used_fallback = False
        try:
            cv = Converter(pdf_path)
            try:
                cv.convert(docx_path, pages=indices)
            finally:
                cv.close()
        except Exception:
            used_fallback = True
            _fallback_fitz_to_docx(pdf_path, docx_path, indices)

        with open(docx_path, "rb") as f:
            docx_bytes = f.read()

    summary = {
        "pages_converted": len(indices),
        "total_pages": total_pages,
        "engine": "pymupdf-fallback" if used_fallback else "pdf2docx",
    }
    return (
        docx_bytes,
        f"{stem}.docx",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        summary,
    )

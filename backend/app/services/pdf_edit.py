import math
import pymupdf


def remove_text_regions(pdf_bytes: bytes, rects: list[dict]) -> bytes:
    """
    Permanently remove ONLY text glyphs inside the specified viewport rectangles
    (top-left origin, scale=1 PDF points) without drawing any white box and while
    keeping all images and vector graphics (stamps, signatures, borders) intact.
    """
    if not rects:
        return pdf_bytes

    doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
    try:
        by_page: dict[int, list[dict]] = {}
        for item in rects:
            if not isinstance(item, dict):
                continue
            page_idx = int(item.get("pageIndex", -1))
            if 0 <= page_idx < len(doc):
                by_page.setdefault(page_idx, []).append(item)

        for page_idx, page_rects in by_page.items():
            page = doc.load_page(page_idx)
            derot = page.derotation_matrix
            page_bounds = page.rect
            added = False
            for r in page_rects:
                x = float(r.get("x", 0))
                y = float(r.get("y", 0))
                w = float(r.get("width", 0))
                h = float(r.get("height", 0))
                if not all(math.isfinite(v) for v in (x, y, w, h)):
                    continue
                if w <= 0 or h <= 0:
                    continue
                rect = pymupdf.Rect(x, y, x + w, y + h)
                if page.rotation:
                    rect = rect * derot
                rect = rect & page_bounds
                if rect.is_empty or rect.width <= 0 or rect.height <= 0:
                    continue
                page.add_redact_annot(rect, fill=False)
                added = True

            if added:
                page.apply_redactions(
                    images=pymupdf.PDF_REDACT_IMAGE_NONE,
                    graphics=pymupdf.PDF_REDACT_LINE_ART_NONE,
                    text=pymupdf.PDF_REDACT_TEXT_REMOVE,
                )

        return doc.tobytes(garbage=3, deflate=True)
    finally:
        doc.close()

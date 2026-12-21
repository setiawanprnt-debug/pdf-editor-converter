import io
import zipfile
import fitz  # PyMuPDF

from app.utils.pages import parse_page_range


def convert_pdf_to_jpg(
    pdf_bytes: bytes,
    stem: str,
    dpi: int = 150,
    quality: int = 88,
    page_range: str | None = None,
) -> tuple[bytes, str, str, dict]:
    """
    Convert selected PDF pages to JPEG image(s).
    Returns (output_bytes, output_filename, media_type, summary_dict).
    """
    dpi = max(72, min(dpi, 300))
    quality = max(40, min(quality, 95))

    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    try:
        indices = parse_page_range(page_range, len(doc))
        scale = dpi / 72.0
        matrix = fitz.Matrix(scale, scale)

        if len(indices) == 1:
            page = doc.load_page(indices[0])
            pix = page.get_pixmap(matrix=matrix, alpha=False)
            jpg_bytes = pix.tobytes("jpeg", jpg_quality=quality)
            filename = f"{stem}_page_{indices[0] + 1}.jpg"
            summary = {
                "pages_converted": 1,
                "total_pages": len(doc),
                "dpi": dpi,
                "is_zip": False,
            }
            return jpg_bytes, filename, "image/jpeg", summary

        zip_buffer = io.BytesIO()
        with zipfile.ZipFile(zip_buffer, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            for idx in indices:
                page = doc.load_page(idx)
                pix = page.get_pixmap(matrix=matrix, alpha=False)
                jpg_bytes = pix.tobytes("jpeg", jpg_quality=quality)
                zf.writestr(f"{stem}_page_{idx + 1:03d}.jpg", jpg_bytes)

        summary = {
            "pages_converted": len(indices),
            "total_pages": len(doc),
            "dpi": dpi,
            "is_zip": True,
        }
        return zip_buffer.getvalue(), f"{stem}_images.zip", "application/zip", summary
    finally:
        doc.close()

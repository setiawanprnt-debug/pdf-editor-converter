import io
import fitz  # PyMuPDF
from PIL import Image


LEVEL_SETTINGS = {
    "low": {"max_dim": None, "jpeg_quality": None, "garbage": 3},
    "medium": {"max_dim": 1400, "jpeg_quality": 72, "garbage": 4},
    "high": {"max_dim": 960, "jpeg_quality": 48, "garbage": 4},
}


def compress_pdf(pdf_bytes: bytes, stem: str, level: str = "medium") -> tuple[bytes, str, str, dict]:
    """
    Compress a PDF using structural cleanup + optional image downsampling/recompression.
    Returns (output_bytes, filename, media_type, summary_dict).
    """
    if level not in LEVEL_SETTINGS:
        level = "medium"

    cfg = LEVEL_SETTINGS[level]
    original_size = len(pdf_bytes)

    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    images_optimized = 0
    try:
        if cfg["jpeg_quality"] is not None:
            seen_xrefs: set[int] = set()
            for page in doc:
                for img_info in page.get_images(full=True):
                    xref = img_info[0]
                    smask = img_info[1]
                    if xref in seen_xrefs or smask != 0:
                        # Skip duplicate images and images with alpha soft masks
                        continue
                    seen_xrefs.add(xref)

                    try:
                        extracted = doc.extract_image(xref)
                    except Exception:
                        continue
                    if not extracted or not extracted.get("image"):
                        continue

                    img_bytes = extracted["image"]
                    try:
                        pil_img = Image.open(io.BytesIO(img_bytes))
                        if pil_img.mode not in ("RGB", "L"):
                            pil_img = pil_img.convert("RGB")

                        max_dim = cfg["max_dim"]
                        if max_dim and max(pil_img.size) > max_dim:
                            pil_img.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)

                        buf = io.BytesIO()
                        pil_img.save(
                            buf,
                            format="JPEG",
                            quality=cfg["jpeg_quality"],
                            optimize=True,
                        )
                        recompressed = buf.getvalue()
                        if len(recompressed) < len(img_bytes):
                            page.replace_image(xref, stream=recompressed)
                            images_optimized += 1
                    except Exception:
                        continue

        compressed_bytes = doc.tobytes(
            garbage=cfg["garbage"],
            deflate=True,
            clean=True,
        )
        total_pages = len(doc)
    finally:
        doc.close()

    # Never return a larger file than original
    kept_original = False
    if len(compressed_bytes) >= original_size:
        compressed_bytes = pdf_bytes
        kept_original = True

    compressed_size = len(compressed_bytes)
    reduction_pct = (
        round((1 - compressed_size / original_size) * 100, 1)
        if original_size > 0
        else 0.0
    )

    summary = {
        "level": level,
        "total_pages": total_pages,
        "original_size": original_size,
        "compressed_size": compressed_size,
        "reduction_percent": max(0.0, reduction_pct),
        "images_optimized": images_optimized,
        "kept_original": kept_original,
    }
    return compressed_bytes, f"{stem}_compressed.pdf", "application/pdf", summary

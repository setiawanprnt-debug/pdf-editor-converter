import json
from urllib.parse import quote
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response

from app.services.pdf_compress import compress_pdf
from app.services.pdf_edit import remove_text_regions
from app.services.pdf_to_excel import convert_pdf_to_excel
from app.services.pdf_to_jpg import convert_pdf_to_jpg
from app.services.pdf_to_word import convert_pdf_to_word
from app.utils.pages import safe_stem

app = FastAPI(title="PDF Studio API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition", "X-Conversion-Summary", "X-Output-Filename"],
)

MAX_EDIT_CONVERT_BYTES = 1 * 1024 * 1024  # 1 MB
MAX_COMPRESS_BYTES = 2 * 1024 * 1024  # 2 MB


async def _read_pdf_upload(
    file: UploadFile, max_bytes: int = MAX_EDIT_CONVERT_BYTES
) -> tuple[bytes, str]:
    filename = file.filename or "document.pdf"
    if not filename.lower().endswith(".pdf") and file.content_type not in (
        "application/pdf",
        "application/x-pdf",
        "application/octet-stream",
    ):
        raise HTTPException(status_code=400, detail="Please upload a valid PDF file.")

    content = await file.read()
    if not content:
        print(f"[upload 400] Empty file uploaded: {filename}")
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(content) > max_bytes:
        limit_mb = max_bytes // (1024 * 1024)
        raise HTTPException(
            status_code=413, detail=f"PDF file exceeds the {limit_mb} MB limit."
        )
    # PDF spec allows the %PDF- header anywhere in the first 1024 bytes
    if b"%PDF" not in content[:1024]:
        print(f"[upload 400] Missing %PDF header in first 1024 bytes: {filename} (head={content[:20]!r})")
        raise HTTPException(status_code=400, detail="File does not appear to be a valid PDF.")

    return content, safe_stem(filename)


def _binary_response(
    data: bytes, filename: str, media_type: str, summary: dict
) -> Response:
    encoded_name = quote(filename)
    headers = {
        "Content-Disposition": f"attachment; filename=\"{filename}\"; filename*=UTF-8''{encoded_name}",
        "X-Output-Filename": filename,
        "X-Conversion-Summary": json.dumps(summary),
    }
    return Response(content=data, media_type=media_type, headers=headers)


@app.get("/api/health")
def health_check() -> dict:
    return {"status": "ok"}


@app.post("/api/convert/jpg")
async def api_convert_jpg(
    file: UploadFile = File(...),
    dpi: int = Form(150),
    quality: int = Form(88),
    page_range: str = Form("all"),
) -> Response:
    pdf_bytes, stem = await _read_pdf_upload(file)
    try:
        out_bytes, out_name, media_type, summary = convert_pdf_to_jpg(
            pdf_bytes, stem, dpi=dpi, quality=quality, page_range=page_range
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"JPG conversion failed: {exc}") from exc

    return _binary_response(out_bytes, out_name, media_type, summary)


@app.post("/api/convert/word")
async def api_convert_word(
    file: UploadFile = File(...),
    page_range: str = Form("all"),
) -> Response:
    pdf_bytes, stem = await _read_pdf_upload(file)
    try:
        out_bytes, out_name, media_type, summary = convert_pdf_to_word(
            pdf_bytes, stem, page_range=page_range
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Word conversion failed: {exc}") from exc

    return _binary_response(out_bytes, out_name, media_type, summary)


@app.post("/api/convert/excel")
async def api_convert_excel(
    file: UploadFile = File(...),
    mode: str = Form("per_page"),
    page_range: str = Form("all"),
) -> Response:
    pdf_bytes, stem = await _read_pdf_upload(file)
    try:
        out_bytes, out_name, media_type, summary = convert_pdf_to_excel(
            pdf_bytes, stem, mode=mode, page_range=page_range
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Excel conversion failed: {exc}") from exc

    return _binary_response(out_bytes, out_name, media_type, summary)


@app.post("/api/compress")
async def api_compress_pdf(
    file: UploadFile = File(...),
    level: str = Form("medium"),
) -> Response:
    pdf_bytes, stem = await _read_pdf_upload(file, max_bytes=MAX_COMPRESS_BYTES)
    try:
        out_bytes, out_name, media_type, summary = compress_pdf(
            pdf_bytes, stem, level=level
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Compression failed: {exc}") from exc

    return _binary_response(out_bytes, out_name, media_type, summary)


@app.post("/api/edit/remove-text")
async def api_remove_text(
    file: UploadFile = File(...),
    rects_json: str = Form("[]"),
) -> Response:
    pdf_bytes, _ = await _read_pdf_upload(file)
    try:
        rects = json.loads(rects_json)
        if not isinstance(rects, list):
            raise ValueError("rects_json must be a JSON array.")
        cleaned = remove_text_regions(pdf_bytes, rects)
    except ValueError as exc:
        print(f"[remove-text 400] {exc}")
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        print(f"[remove-text 500] {exc}")
        raise HTTPException(status_code=500, detail=f"Text removal failed: {exc}") from exc

    return Response(content=cleaned, media_type="application/pdf")

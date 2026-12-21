from pathlib import Path
import re


def safe_stem(filename: str | None, fallback: str = "document") -> str:
    """Return a filesystem-safe filename stem without extension."""
    if not filename:
        return fallback
    stem = Path(filename).stem.strip()
    cleaned = re.sub(r'[<>:"/\\|?*\x00-\x1f]+', "_", stem)
    return cleaned or fallback


def parse_page_range(page_range: str | None, total_pages: int) -> list[int]:
    """Parse a 1-based page range string (e.g. '1-3, 5') into sorted 0-based indices."""
    if total_pages <= 0:
        raise ValueError("PDF has no pages.")

    if not page_range or not page_range.strip() or page_range.strip().lower() == "all":
        return list(range(total_pages))

    selected: set[int] = set()
    parts = [p.strip() for p in page_range.split(",") if p.strip()]
    if not parts:
        return list(range(total_pages))

    for part in parts:
        if "-" in part:
            bounds = part.split("-", 1)
            if len(bounds) != 2 or not bounds[0].strip().isdigit() or not bounds[1].strip().isdigit():
                raise ValueError(f"Invalid page range segment: '{part}'")
            start = int(bounds[0].strip())
            end = int(bounds[1].strip())
            if start < 1 or end > total_pages or start > end:
                raise ValueError(
                    f"Page range '{part}' is out of bounds (1-{total_pages})."
                )
            for page_num in range(start, end + 1):
                selected.add(page_num - 1)
        else:
            if not part.isdigit():
                raise ValueError(f"Invalid page number: '{part}'")
            page_num = int(part)
            if page_num < 1 or page_num > total_pages:
                raise ValueError(
                    f"Page number {page_num} is out of bounds (1-{total_pages})."
                )
            selected.add(page_num - 1)

    if not selected:
        raise ValueError("No valid pages selected.")

    return sorted(selected)

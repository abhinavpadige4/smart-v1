"""
Report-block-aware chunker for energy_data_reports.txt.
"""
import re
import uuid  # Added for Qdrant compatible IDs
from dataclasses import dataclass
from typing import Iterator, List
from app.core.config import settings

# Matches the start of a report block
REPORT_HEADER_RE = re.compile(
    r"Report for House (MAC\d+)\s+on\s+(\d{4}-\d{2}-\d{2}):",
    re.MULTILINE,
)

TEMP_RE = re.compile(r"average temperature was\s+(-?\d+\.?\d*)C")
CONSUMPTION_RE = re.compile(r"Total daily consumption:\s+(\d+\.?\d*)\s+kWh")
PREDICTED_RE = re.compile(r"Predicted consumption was\s+(\d+\.?\d*)\s+kWh")
WEEKDAY_RE = re.compile(r"It was a \w+,\s+a\s+(weekday|weekend)")
ANOMALY_RE = re.compile(r"Status:\s+(.+?)\.", re.DOTALL)


@dataclass
class ReportBlock:
    lclid: str
    date: str
    raw_text: str
    temp: float | None
    total_kwh: float | None
    predicted_kwh: float | None
    day_type: str | None
    status: str | None

    def to_metadata(self) -> dict:
        return {
            "lclid": self.lclid,
            "date": self.date,
            "temp": self.temp,
            "total_kwh": self.total_kwh,
            "predicted_kwh": self.predicted_kwh,
            "day_type": self.day_type,
            "status": (self.status or "").strip()[:200],
            "has_anomaly": "anomaly" in (self.status or "").lower(),
        }


def _parse_block(text: str) -> ReportBlock:
    m = REPORT_HEADER_RE.search(text)
    if not m:
        lclid, date = "UNKNOWN", "UNKNOWN"
    else:
        lclid, date = m.group(1), m.group(2)

    temp_m = TEMP_RE.search(text)
    cons_m = CONSUMPTION_RE.search(text)
    pred_m = PREDICTED_RE.search(text)
    wd_m = WEEKDAY_RE.search(text)
    an_m = ANOMALY_RE.search(text)

    return ReportBlock(
        lclid=lclid,
        date=date,
        raw_text=text.strip(),
        temp=float(temp_m.group(1)) if temp_m else None,
        total_kwh=float(cons_m.group(1)) if cons_m else None,
        predicted_kwh=float(pred_m.group(1)) if pred_m else None,
        day_type=wd_m.group(1) if wd_m else None,
        status=an_m.group(1).strip() if an_m else None,
    )


def stream_report_blocks(file_path) -> Iterator[ReportBlock]:
    buffer: list[str] = []
    with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
        for line in f:
            if REPORT_HEADER_RE.search(line) and buffer:
                yield _parse_block("".join(buffer))
                buffer = [line]
            else:
                buffer.append(line)
        if buffer:
            yield _parse_block("".join(buffer))


@dataclass
class Chunk:
    chunk_id: str
    text: str
    metadata: dict
    report_count: int


def build_chunks(blocks: List[ReportBlock], start_idx: int) -> Chunk:
    chunk_text = "\n\n".join(b.raw_text for b in blocks)
    primary = blocks[0]
    
    # Qdrant requires IDs to be integers or UUIDs. We generate a UUID.
    chunk_id = str(uuid.uuid4())
    
    # Handle cases where the first block is a file header (UNKNOWN)
    lclid = primary.lclid if primary.lclid != "UNKNOWN" else "HEADER"
    date = primary.date if primary.date != "UNKNOWN" else "N/A"

    metadata = {
        **primary.to_metadata(),
        "lclid": lclid,  # Overwrite with cleaned lclid
        "date": date,    # Overwrite with cleaned date
        "chunk_index": start_idx,
        "report_count": len(blocks),
        "house_ids": ",".join(b.lclid for b in blocks[:20]),
        "date_range_start": blocks[0].date,
        "date_range_end": blocks[-1].date,
        "any_anomaly": any("anomaly" in (b.status or "").lower() for b in blocks),
    }
    return Chunk(chunk_id=chunk_id, text=chunk_text, metadata=metadata, report_count=len(blocks))


def stream_chunks(file_path) -> Iterator[Chunk]:
    n_per = settings.REPORTS_PER_CHUNK
    overlap = settings.CHUNK_OVERLAP_REPORTS

    window: List[ReportBlock] = []
    chunk_idx = 0

    for block in stream_report_blocks(file_path):
        window.append(block)

        if len(window) >= n_per:
            yield build_chunks(window[:n_per], chunk_idx)
            chunk_idx += 1
            window = window[n_per - overlap:] if overlap else []
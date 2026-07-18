"""
RAG Ingestion orchestrator.
"""
from typing import List
from tqdm import tqdm

from app.core.config import settings
from app.services.chunker import stream_chunks, Chunk
from app.services.embedder import embed_texts
from app.services.vector_store import (
    ensure_index,
    existing_chunk_ids,
    upsert_chunks,
)


def ingest():
    print("=" * 60)
    print("SmartGrid AI — RAG Ingestion")
    print("=" * 60)
    print(f"Source file   : {settings.REPORTS_FILE_PATH}")
    print(f"Reports/chunk : {settings.REPORTS_PER_CHUNK}")
    print(f"Embedding     : {settings.EMBEDDING_MODEL}")
    print(f"Collection    : {settings.QDRANT_COLLECTION_NAME}")
    print("=" * 60)

    ensure_index()
    already = existing_chunk_ids()

    pending_chunks: List[Chunk] = []
    total_written = 0
    total_skipped = 0

    pbar = tqdm(stream_chunks(settings.REPORTS_FILE_PATH), desc="ingest", unit="chunk")
    for chunk in pbar:
        if chunk.chunk_id in already:
            total_skipped += 1
            continue

        pending_chunks.append(chunk)

        if len(pending_chunks) >= settings.MAX_CHUNKS_IN_MEMORY:
            total_written += _flush(pending_chunks)
            pending_chunks.clear()
        pbar.set_postfix(written=total_written, skipped=total_skipped, pending=len(pending_chunks))

    if pending_chunks:
        total_written += _flush(pending_chunks)

    print("\n" + "=" * 60)
    print(f"✅ Ingestion complete. Written: {total_written}  Skipped: {total_skipped}")
    print("=" * 60)


def _flush(chunks: List[Chunk]) -> int:
    texts = [c.text for c in chunks]
    vectors = embed_texts(texts)
    if len(vectors) != len(chunks):
        raise RuntimeError(f"Embedding count mismatch: {len(vectors)} vs {len(chunks)}")
    return upsert_chunks(chunks, vectors)
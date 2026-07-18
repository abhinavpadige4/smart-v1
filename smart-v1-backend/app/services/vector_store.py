"""
Qdrant vector store. Handles collection creation, id-based resume, batched upsert.
"""
from qdrant_client import QdrantClient
from qdrant_client.models import Distance, VectorParams, PointStruct
from qdrant_client.http.exceptions import UnexpectedResponse
from typing import List, Iterable
from app.core.config import settings
from app.services.chunker import Chunk

_client_instance: QdrantClient | None = None

def _client() -> QdrantClient:
    global _client_instance
    if _client_instance is None:
        _client_instance = QdrantClient(
            url=settings.QDRANT_URL,
            api_key=settings.QDRANT_API_KEY,
            timeout=120,  # <-- THIS IS THE FIX. It prevents the write timeout crash.
        )
    return _client_instance

def ensure_index() -> None:
    try:
        _client().get_collection(settings.QDRANT_COLLECTION_NAME)
        print(f"[vector_store] collection '{settings.QDRANT_COLLECTION_NAME}' already exists.")
    except UnexpectedResponse:
        print(f"[vector_store] creating collection '{settings.QDRANT_COLLECTION_NAME}'...")
        _client().create_collection(
            collection_name=settings.QDRANT_COLLECTION_NAME,
            vectors_config=VectorParams(size=settings.EMBEDDING_DIM, distance=Distance.COSINE),
        )
        print("[vector_store] collection created.")
    except Exception as e:
        print(f"[vector_store] Error ensuring collection: {e}")

def existing_chunk_ids() -> set[str]:
    ids = set()
    offset = None
    while True:
        records, offset = _client().scroll(
            collection_name=settings.QDRANT_COLLECTION_NAME,
            limit=1000,
            offset=offset,
            with_payload=False,
            with_vectors=False
        )
        if not records:
            break
        ids.update(r.id for r in records)
        if offset is None:
            break
    print(f"[vector_store] {len(ids)} existing chunks found.")
    return ids

def upsert_chunks(chunks: Iterable[Chunk], vectors: List[List[float]]) -> int:
    batch_size = 100
    written = 0
    items = list(zip(chunks, vectors))
    
    for i in range(0, len(items), batch_size):
        batch = items[i : i + batch_size]
        points = [
            PointStruct(
                id=c.chunk_id,
                vector=v,
                payload={
                    **c.metadata,
                    "text": c.text
                }
            )
            for c, v in batch
        ]
        _client().upsert(
            collection_name=settings.QDRANT_COLLECTION_NAME,
            points=points
        )
        written += len(batch)
    return written
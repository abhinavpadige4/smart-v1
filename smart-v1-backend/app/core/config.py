"""
Application settings loaded from `.env`.

`pydantic-settings` is strict by default; we explicitly declare every env var
the rest of the code reads. Extra env vars are ignored so adding new vars to
`.env` doesn't crash startup.
"""
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # --- Database -----------------------------------------------------------
    NEON_URL: str

    # --- HTTP --------------------------------------------------------------
    # Comma-separated list of allowed CORS origins. Use "*" for any origin
    # (development only - DO NOT in production).
    CORS_ALLOW_ORIGINS: str = "*"

    # --- HTTP server -------------------------------------------------------
    APP_HOST: str = "0.0.0.0"
    APP_PORT: int = 8000

    # --- Logging -----------------------------------------------------------
    LOG_LEVEL: str = "INFO"

    # --- RAG: Project Paths -------------------------------------------------
    PROJECT_ROOT: Path = Path(__file__).resolve().parents[2]
    REPORTS_FILE_PATH: Path = PROJECT_ROOT / "data" / "energy_data_reports.txt"

    # --- RAG: Vector Database (Qdrant) -------------------------------------
    QDRANT_URL: str
    QDRANT_API_KEY: str
    QDRANT_COLLECTION_NAME: str = "smart-v1"

    # --- RAG: Embeddings (Hugging Face) ------------------------------------
    HF_API_TOKEN: str
    EMBEDDING_MODEL: str = "BAAI/bge-m3"
    EMBEDDING_DIM: int = 1024
    EMBEDDING_BATCH_SIZE: int = 5

    # --- RAG: LLMs (via LiteLLM Gateway) -----------------------------------
    # We use Groq as primary and NVIDIA NIM as fallback
    LLM_PRIMARY: str = "groq/llama-3.3-70b-versatile"
    LLM_FALLBACK: str = "nvidia_nim/meta/llama-3.1-70b-instruct"

    # --- RAG: Reranker (Cohere) --------------------------------------------
    COHERE_API_KEY: str

        # --- RAG: Chunking Strategy --------------------------------------------
    REPORTS_PER_CHUNK: int = 12
    CHUNK_OVERLAP_REPORTS: int = 1
    MAX_CHUNKS_IN_MEMORY: int = 50  # <-- Add this line

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",          # ignore unknown env vars instead of crashing
        case_sensitive=False,    # .env keys are conventionally upper-case,
                                 # but tolerate lower-case too.
    )


# Keep the exact same instantiation your existing code expects
settings = Settings()


def cors_origins() -> List[str]:
    """Parse CORS_ALLOW_ORIGINS into a list. '*' becomes ['*']."""
    raw = (settings.CORS_ALLOW_ORIGINS or "").strip()
    if not raw or raw == "*":
        return ["*"]
    return [o.strip() for o in raw.split(",") if o.strip()]
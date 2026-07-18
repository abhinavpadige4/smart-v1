"""
Embedding service — Local CPU inference using SentenceTransformers.
Uses BGE-M3 to match the vectors we created in Kaggle.
"""
from sentence_transformers import SentenceTransformer
from typing import List
from app.core.config import settings

# Load the model once into memory (runs on CPU perfectly fine for single queries)
print("[embedder] Loading BGE-M3 model onto CPU (this happens once)...")
_model = SentenceTransformer(settings.EMBEDDING_MODEL, device="cpu")

def embed_query(text: str) -> List[float]:
    """Embed a single user question for searching."""
    # We encode the text and convert it to a list of floats
    vector = _model.encode(text, show_progress_bar=False).tolist()
    return vector
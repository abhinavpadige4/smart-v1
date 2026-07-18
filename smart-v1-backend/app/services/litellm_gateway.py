"""
LiteLLM Gateway — single entry point for ALL LLM + embedding calls.
Switch providers / add fallbacks without touching business logic.
"""
import os
import litellm
from app.core.config import settings

# ---------- Global LiteLLM config ----------
litellm.set_verbose = False
litellm.drop_params = True                       # silently drop unsupported params
litellm.success_callback = ["console"]           # swap for langfuse/otel later

# Map our settings to the environment variables LiteLLM expects
os.environ["HUGGINGFACE_API_KEY"] = settings.HF_API_TOKEN
os.environ["HF_TOKEN"] = settings.HF_API_TOKEN
os.environ["COHERE_API_KEY"] = settings.COHERE_API_KEY

# For LLMs, LiteLLM expects these specific names based on the provider prefix
# We will add GROQ_API_KEY and NVIDIA_API_KEY directly to .env (see below)

def get_embedding_model() -> str:
    return settings.EMBEDDING_MODEL

def get_llm_model() -> str:
    return settings.LLM_PRIMARY

def get_llm_fallback() -> str:
    return settings.LLM_FALLBACK
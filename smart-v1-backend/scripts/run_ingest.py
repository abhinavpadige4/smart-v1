"""
CLI entrypoint for RAG ingestion.
Usage:  python scripts/run_ingest.py
"""
import sys
import os

# Fix Python path so it can find the 'app' module from the project root
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

print("Starting SmartGrid RAG Ingestion script...")

try:
    from app.services.rag_ingest import ingest
    if __name__ == "__main__":
        ingest()
except Exception as e:
    print(f"❌ An error occurred during import or execution: {e}")
    import traceback
    traceback.print_exc()
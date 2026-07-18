"""
RAG Retrieval & Generation Service.
Handles: Query Embedding -> Qdrant Search -> Cohere Rerank (Report-Level) -> LLM Generation
"""
import litellm
import re
from app.core.config import settings
from app.services.vector_store import _client
from app.services.embedder import embed_query

def answer_question(user_query: str) -> dict:
    print(f"[rag_retriever] Received question: {user_query}")

    # 1. Embed the user's question
    print("[rag_retriever] Embedding question...")
    query_vector = embed_query(user_query)

    # 2. Search Qdrant for Top 20 chunks
    print("[rag_retriever] Searching Qdrant...")
    search_response = _client().query_points(
        collection_name=settings.QDRANT_COLLECTION_NAME,
        query=query_vector,
        limit=20
    )
    
    # Extract the text from the chunks
    chunk_texts = [point.payload["text"] for point in search_response.points]
    if not chunk_texts:
        return {"answer": "I couldn't find any data related to your question.", "sources": []}

    # 3. Split chunks back into individual reports
    # This fixes the "messy context" issue by isolating exact reports
    all_reports = []
    for chunk in chunk_texts:
        # Split on "Report for House" and clean up
        parts = re.split(r"(?=Report for House )", chunk)
        all_reports.extend([p.strip() for p in parts if p.strip()])
        
    print(f"[rag_retriever] Extracted {len(all_reports)} individual reports from chunks.")

    # 4. Rerank the INDIVIDUAL reports to find the absolute best Top 3
    print("[rag_retriever] Reranking individual reports with Cohere...")
    rerank_resp = litellm.rerank(
        model="cohere/rerank-english-v3.0",
        query=user_query,
        documents=all_reports,
        top_n=3
    )
    
    # Get the actual text of the top 3 reports
    top_reports = [all_reports[result["index"]] for result in rerank_resp.results]
    
    # 5. Generate the final answer with Groq
    print("[rag_retriever] Generating answer with Groq...")
    context_str = "\n\n".join(top_reports)
    
    prompt = f"""You are SmartGrid AI, an expert energy analyst assistant.
Use the following energy report chunks to answer the user's question.
If the answer is not in the provided context, say "I don't have enough data to answer that."

Context Data:
{context_str}

User Question: {user_query}
"""
    
    completion_resp = litellm.completion(
        model=settings.LLM_PRIMARY,
        messages=[{"role": "user", "content": prompt}],
        temperature=0.3
    )
    
    final_answer = completion_resp.choices[0].message.content
    print("[rag_retriever] Answer generated successfully.")
    
    return {
        "answer": final_answer,
        "sources": top_reports
    }
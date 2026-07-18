"""
RAG Orchestrator: The master pipeline that ties Guardrails, Router, Vector, and SQL together.
"""
import re
import litellm
from app.core.config import settings
from app.services.guardrails import is_relevant_question
from app.services.rag_router import route_question
from app.services.rag_retriever import answer_question
from app.services.text_to_sql import answer_question_with_sql

# Regex patterns for instant conversational routing
GREETING_RE = re.compile(r"^(h+i+|h+e+l+o+|h+e+y+|yo|howdy|greetings|good (morning|afternoon|evening)|how are you|how r u|wassup|whats up)\b", re.IGNORECASE)
ESCALATION_RE = re.compile(r"\b(human|manager|support|contact|higher authorit|escalate|complaint|representative|call you|phone number|real person)\b", re.IGNORECASE)
# Catch destructive database commands instantly
DESTRUCTIVE_RE = re.compile(r"\b(delete|drop|truncate|alter|update|insert|modify|erase|remove)\b.*\b(table|database|record|row|column|data|entry)\b", re.IGNORECASE)

def generate_response(user_query: str) -> dict:
    print(f"\n[orchestrator] New Query: {user_query}")
    user_query_lower = user_query.lower().strip()
    
    # -----------------------------------------------------------------
    # 0. Conversational, Escalation & Security Layer (Instant routing)
    # -----------------------------------------------------------------
    
    # Handle greetings (hi, hello, hiiii, how are you, etc.)
    if GREETING_RE.match(user_query_lower):
        print("[orchestrator] Handled by: Greeting Logic")
        return {
            "answer": "Hello! I am SmartGrid AI. I'm doing great, thank you for asking. How can I help you analyze energy consumption, anomalies, or household data today?",
            "sources": []
        }
        
    # Handle human escalation (contact manager, real person, support, etc.)
    if ESCALATION_RE.search(user_query_lower):
        print("[orchestrator] Handled by: Escalation Logic")
        return {
            "answer": "If you need to discuss a complex issue or speak with a human representative from higher management, please contact our support line at 8639081837. For energy data queries, I am fully equipped to assist you right here!",
            "sources": []
        }

    # Handle destructive intent (delete table, drop database, etc.)
    if DESTRUCTIVE_RE.search(user_query_lower):
        print("[orchestrator] Handled by: Destructive Intent Block")
        return {
            "answer": "I am SmartGrid AI, a read-only analytics assistant. I cannot perform database modifications, deletions, or updates. I can only help you fetch and analyze energy consumption data. Please ask me a question about the data!",
            "sources": []
        }

    # -----------------------------------------------------------------
    # 1. Guardrail Check (Block irrelevant questions like "write a poem")
    # -----------------------------------------------------------------
    if not is_relevant_question(user_query):
        print("[orchestrator] Blocked by Guardrail.")
        return {
            "answer": "I am SmartGrid AI. I can only answer questions related to energy consumption, smart meters, anomalies, and household data. If you need to contact human support regarding account issues, please call 8639081837.",
            "sources": []
        }
    
    # -----------------------------------------------------------------
    # 2. Route the Question (Vector, SQL, or Both)
    # -----------------------------------------------------------------
    route = route_question(user_query)
    print(f"[orchestrator] Routed to: {route}")
    
    context_data = []
    sources = []
    
    # -----------------------------------------------------------------
    # 3. Execute Path(s)
    # -----------------------------------------------------------------
    if route in ["VECTOR", "BOTH"]:
        print("[orchestrator] Running Vector RAG...")
        # Clean the query for vector search to prevent number confusion
        clean_query = re.sub(r"exactly \d+\.?\d* kwh", "energy consumption", user_query, flags=re.IGNORECASE)
        vec_response = answer_question(clean_query)
        if vec_response.get("sources"):
            context_data.extend(vec_response["sources"])
            sources.extend(vec_response["sources"])
            
    if route in ["SQL", "BOTH"]:
        print("[orchestrator] Running Text-to-SQL...")
        sql_response = answer_question_with_sql(user_query)
        if sql_response.get("sources"):
            context_data.extend(sql_response["sources"])
            sources.extend(sql_response["sources"])
            
    # If nothing was found in the database or vector store
    if not context_data:
        return {
            "answer": "I couldn't find enough data in our records to answer that question. If this is a billing or account issue, please contact human support at 8639081837.",
            "sources": []
        }
        
    # -----------------------------------------------------------------
    # 4. Synthesize Final Answer (Enhanced Prompt for SQL analysis)
    # -----------------------------------------------------------------
    print("[orchestrator] Synthesizing final answer...")
    context_str = "\n\n---\n\n".join(context_data)
    
    prompt = f"""You are SmartGrid AI, an expert energy analyst assistant.
Use the following retrieved context (which may include text reports and exact SQL database results) to answer the user's question.

If SQL data is present, analyze the columns to provide context. For example:
- Compare 'total_actual_kwh' vs 'total_predicted_kwh'.
- Use 'avg_temp' to mention the weather.
- Use 'is_weekend' or 'day_of_week' to mention if it was a weekend.
- Use 'anomalies_detected' to state if an anomaly occurred.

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
    
    return {
        "answer": final_answer,
        "sources": sources
    }
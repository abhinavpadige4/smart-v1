"""
Hybrid Router Service: Classifies user intent to route to Vector, SQL, or Both.
"""
import re
import litellm
from app.core.config import settings

def route_question(user_query: str) -> str:
    """
    Returns one of: 'VECTOR', 'SQL', or 'BOTH'
    """
    # If the user asks about a specific MAC ID, always include SQL to get the exact data.
    if re.search(r"MAC\d{6}", user_query, re.IGNORECASE):
        # If they also ask "why" or "context", use BOTH. Otherwise, just SQL.
        if any(word in user_query.lower() for word in ["why", "reason", "context", "explain", "summary"]):
            return "BOTH"
        else:
            return "SQL"

    prompt = f"""You are a routing agent for an energy analytics system.
Analyze the user's question and classify it into one of three paths:

1. "SQL": The user wants exact numbers, math, aggregations (sum, average, max), or specific database lookups. (e.g., "What is the exact total kwh for MAC001?", "How many houses had anomalies?")
2. "VECTOR": The user wants summaries, reasons, context, or reports. (e.g., "Why did house MAC002 use so much power?", "Summarize the weekend reports for MAC003")
3. "BOTH": The user asks for a reason/context AND specifies an exact metric or date that requires precise database lookup.

User Question: "{user_query}"

Respond with ONLY ONE WORD: SQL, VECTOR, or BOTH.
"""
    try:
        resp = litellm.completion(
            model=settings.LLM_PRIMARY,
            messages=[{"role": "user", "content": prompt}],
            temperature=0.0
        )
        route = resp.choices[0].message.content.strip().upper()
        
        if "SQL" in route and "BOTH" not in route:
            return "SQL"
        elif "VECTOR" in route:
            return "VECTOR"
        elif "BOTH" in route:
            return "BOTH"
        else:
            return "VECTOR" # Default fallback
    except Exception:
        return "VECTOR"
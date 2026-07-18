"""
Guardrails Service: Checks if the user's question is relevant to the system.
"""
import litellm
from app.core.config import settings

def is_relevant_question(user_query: str) -> bool:
    """
    Uses a fast LLM to check if the question is related to energy/meters.
    Prevents users from asking "Who won the football game?" or "Write me a poem".
    """
    prompt = f"""You are a strict security filter for an energy analytics application.
Determine if the user's question is related to energy consumption, smart meters, household data, weather, anomalies, or database queries.

User Question: "{user_query}"

Respond with ONLY "YES" or "NO".
"""
    try:
        resp = litellm.completion(
            model=settings.LLM_PRIMARY,
            messages=[{"role": "user", "content": prompt}],
            temperature=0.0
        )
        answer = resp.choices[0].message.content.strip().upper()
        return answer.startswith("YES")
    except Exception:
        # If the guardrail fails, default to allowing the question
        return True
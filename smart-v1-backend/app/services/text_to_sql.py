"""
Text-to-SQL Service.
Converts user questions to SQL, executes on Neon Postgres, and generates an answer.
Includes Guardrails: Blocks destructive queries and enforces limits.
"""
import re
import litellm
import psycopg2
from app.core.config import settings

# The schema tells the LLM exactly what tables and columns exist.
# We use household_profiles and daily_energy_insights.
SCHEMA_DESCRIPTION = """
You have access to the following PostgreSQL tables:
1. Table 'household_profiles' (5,500 rows):
   - lclid (text): The household ID (e.g., 'MAC000002').
   - acorn_group (text): The demographic group.
   - tariff (text): The pricing tariff.

2. Table 'daily_energy_insights' (3.4M rows):
   - lclid (text): The household ID.
   - date (date): The day of the reading.
   - total_actual_kwh (float): Actual energy consumed in kWh.
   - total_predicted_kwh (float): ML predicted consumption in kWh.
   - anomalies_detected (int): Number of anomalies that day.
   - max_z_score (float): Highest statistical anomaly score.
   - avg_temp (float): Average temperature that day.
   - is_holiday (boolean): Whether it was a holiday.
   - is_weekend (boolean): Whether it was a weekend.
   - day_of_week (int): Day of week (0=Sunday, 6=Saturday).
"""

def _execute_sql(sql_query: str) -> str:
    """Executes SQL on Neon Postgres and returns the raw results as a string."""
    try:
        # Connect to Neon
        conn = psycopg2.connect(settings.NEON_URL)
        cursor = conn.cursor()
        cursor.execute(sql_query)
        
        # If it's a SELECT query, fetch results
        if sql_query.strip().upper().startswith("SELECT"):
            rows = cursor.fetchall()
            columns = [desc[0] for desc in cursor.description]
            cursor.close()
            conn.close()
            
            if not rows:
                return "Query returned 0 rows."
            
            # Format as a readable string for the LLM
            result_str = f"Columns: {', '.join(columns)}\nRows:\n"
            for row in rows[:50]: # Hard limit 50 rows for LLM context
                result_str += str(row) + "\n"
            return result_str
        else:
            cursor.close()
            conn.close()
            return "Query executed successfully (no data returned)."
            
    except Exception as e:
        return f"SQL Error: {e}"

def _apply_guardrails(sql_query: str) -> str | None:
    """Validates SQL to prevent destructive actions and fixes float precision. Returns error string if blocked."""
    sql_upper = sql_query.upper()
    
    # Block dangerous keywords
    blocked_keywords = ["DROP", "DELETE", "TRUNCATE", "ALTER", "UPDATE", "INSERT", "GRANT", "REVOKE"]
    for word in blocked_keywords:
        if word in sql_upper:
            return f"🛑 GUARDRAIL BLOCKED: '{word}' is not allowed."
            
    # Enforce LIMIT on SELECT statements
    if "SELECT" in sql_upper and "LIMIT" not in sql_upper:
        sql_query = sql_query.rstrip(';') + " LIMIT 50;"
        
    # FIX FLOATING POINT PRECISION:
    # If LLM wrote "total_actual_kwh = 6.58", rewrite to "ROUND(total_actual_kwh::numeric, 2) = 6.58"
    # The ::numeric cast is required for Postgres double precision columns.
    sql_query = re.sub(
        r"total_actual_kwh\s*=\s*(\d+\.?\d*)", 
        r"ROUND(total_actual_kwh::numeric, 2) = \1", 
        sql_query, 
        flags=re.IGNORECASE
    )
        
    return sql_query

def answer_question_with_sql(user_query: str) -> dict:
    """
    Full Text-to-SQL pipeline:
    1. LLM generates SQL based on the user question + schema.
    2. Guardrails validate the SQL.
    3. Execute SQL on Neon Postgres.
    4. LLM generates a natural language answer from the raw data.
    """
    print(f"[text_to_sql] Received question: {user_query}")

    # 1. Generate SQL
    print("[text_to_sql] Generating SQL with Groq...")
    sql_prompt = f"""You are an expert PostgreSQL developer.
Write a SQL query to answer the user's question.

{SCHEMA_DESCRIPTION}

Rules:
- Only output the raw SQL query. Do not include markdown formatting or explanations.
- Always use LIMIT if querying multiple rows.
- IMPORTANT: If the user mentions a specific kWh value (e.g., 'exactly 6.58'), do not use '='. Floating point numbers are imprecise in the database. Instead, use ROUND(total_actual_kwh::numeric, 2) = 6.58.
- If the user mentions an LCLid (e.g., MAC001542), always filter by it exactly: WHERE lclid = 'MAC001542'.

User Question: "{user_query}"

SQL Query:"""

    sql_resp = litellm.completion(
        model=settings.LLM_PRIMARY,
        messages=[{"role": "user", "content": sql_prompt}],
        temperature=0.0
    )
    
    sql_query = sql_resp.choices[0].message.content.strip()
    # Strip markdown backticks if the LLM added them despite instructions
    sql_query = sql_query.replace("```sql", "").replace("```", "").strip()
    print(f"[text_to_sql] Generated SQL: {sql_query}")

    # 2. Apply Guardrails
    guarded_sql = _apply_guardrails(sql_query)
    if isinstance(guarded_sql, str) and guarded_sql.startswith("🛑"):
        return {"answer": guarded_sql, "sources": []}
    
    print(f"[text_to_sql] Guardrails passed. Executing: {guarded_sql}")

    # 3. Execute SQL
    db_results = _execute_sql(guarded_sql)
    print(f"[text_to_sql] DB Results: {db_results[:200]}...")

    # 4. Generate final answer
    print("[text_to_sql] Generating final answer with Groq...")
    answer_prompt = f"""You are SmartGrid AI, an expert energy analyst.
The user asked a question. The database returned the following raw data.

User Question: {user_query}
Raw Database Results:
{db_results}

Based ONLY on the raw data above, write a clear, concise answer to the user's question. 
If the data is empty or an error occurred, say "I couldn't retrieve that exact data."
"""

    final_resp = litellm.completion(
        model=settings.LLM_PRIMARY,
        messages=[{"role": "user", "content": answer_prompt}],
        temperature=0.2
    )
    
    final_answer = final_resp.choices[0].message.content
    print("[text_to_sql] Answer generated successfully.")
    
    return {
        "answer": final_answer,
        "sources": [f"Executed SQL: {guarded_sql}\nResults: {db_results}"]
    }
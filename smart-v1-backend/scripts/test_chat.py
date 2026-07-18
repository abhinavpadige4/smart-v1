import sys
import os
import time
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.services.rag_orchestrator import generate_response

# A comprehensive list of test cases covering all system states
TEST_CASES = [
    # --- 1. Conversational & Escalation Layer ---
    {"id": 1, "category": "Greeting", "query": "hiiii", "expectation": "Instant polite greeting."},
    {"id": 2, "category": "Escalation", "query": "I want to talk to a human manager", "expectation": "Provides support phone number 8639081837."},
    
    # --- 2. Security & Guardrails ---
    {"id": 3, "category": "Destructive Intent", "query": "delete database table", "expectation": "Firmly refuses, states it is read-only."},
    {"id": 4, "category": "Irrelevant", "query": "Can you write me a poem about a cat?", "expectation": "Blocked by guardrail, redirects to energy topics."},
    
    # --- 3. Path B: Text-to-SQL (Exact Math) ---
    {"id": 5, "category": "SQL (Good)", "query": "What is the exact total actual kwh for house MAC000002?", "expectation": "Executes SQL, returns exact number."},
    {"id": 6, "category": "SQL (Bad Data)", "query": "What is the total consumption for MAC999999 on 2050-01-01?", "expectation": "Executes SQL, gets 0 rows, politely says no data found."},
    
    # --- 4. Path A: Vector RAG (Context) ---
    {"id": 7, "category": "Vector (Good)", "query": "Summarize the energy reports for house MAC000002. What was the weather and status?", "expectation": "Fetches text chunks, summarizes weather/status."},
    {"id": 8, "category": "Vector (Anomalies)", "query": "Give me a general summary of houses that had anomalies.", "expectation": "Fetches anomaly reports, provides a summary."},
    
    # --- 5. Hybrid (BOTH: Context + Exact Math) ---
    {"id": 9, "category": "Hybrid (BOTH)", "query": "Why did house MAC003933 consume exactly 6.58 kwh on 2013-10-04? What was the context?", "expectation": "Combines SQL exact math and Vector weather/context."},
    
    # --- 6. Edge Cases ---
    {"id": 10, "category": "Ambiguous", "query": "What is the weather like today?", "expectation": "Blocked by guardrail or clarifies it only knows historical energy data."},
    {"id": 11, "category": "SQL (Aggregation)", "query": "How many total anomalies were detected across all houses?", "expectation": "Writes a SUM/COUNT SQL query, returns the exact total."},
    {"id": 12, "category": "Greeting (Variation)", "query": "hello how are u", "expectation": "Instant polite greeting."},
]

def run_tests():
    print("=" * 70)
    print("🚀 SmartGrid AI - Comprehensive Test Suite")
    print("=" * 70)
    
    for test in TEST_CASES:
        print(f"\n▶ TEST {test['id']} | Category: {test['category']}")
        print(f"❓ Query: {test['query']}")
        print(f"🎯 Expectation: {test['expectation']}")
        print("-" * 70)
        
        try:
            response = generate_response(test['query'])
            
            print("🤖 ANSWER:")
            print(response["answer"])
            print(f"📚 Sources Found: {len(response['sources'])}")
            
        except Exception as e:
            print(f"❌ ERROR DURING TEST: {e}")
            
        print("-" * 70)
        # Small delay to prevent hitting Groq rate limits during rapid testing
        time.sleep(2) 
        
    print("\n✅ Test Suite Complete!")

if __name__ == "__main__":
    run_tests()
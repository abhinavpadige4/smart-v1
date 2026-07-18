import sys
import os
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.services.text_to_sql import answer_question_with_sql

if __name__ == "__main__":
    print("--- SmartGrid AI Text-to-SQL Test ---")
    # Ask a math/exact data question
    question = "What is the exact total actual kwh for house MAC003933 on 2013-10-04?"
    print(f"Question: {question}\n")
    
    response = answer_question_with_sql(question)
    
    print("\n" + "="*50)
    print("🤖 ANSWER:")
    print("="*50)
    print(response["answer"])
    
    print("\n" + "="*50)
    print("📚 SQL USED:")
    print("="*50)
    for src in response["sources"]:
        print(src)
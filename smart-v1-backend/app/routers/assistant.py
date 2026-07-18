"""
Assistant router - SmartGrid AI frontend chat endpoint.

Endpoint:
    POST /api/assistant/chat   body: { message: str } -> { reply: str, sources: list[str] }

This now uses the Hybrid RAG Orchestrator (Guardrails -> Router -> Vector/SQL).
"""
from __future__ import annotations

import logging

# MAKE SURE THIS LINE HAS 'Depends' IN IT!
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.dashboard import ChatRequest, ChatResponse
from app.services.rag_orchestrator import generate_response

router = APIRouter()
logger = logging.getLogger(__name__)


@router.post(
    "/assistant/chat",
    response_model=ChatResponse,
    summary="RAG-style chat grounded in household + grid context",
)
def assistant_chat(payload: ChatRequest, db: Session = Depends(get_db)):
    msg = (payload.message or "").strip()
    if not msg:
        raise HTTPException(status_code=422, detail="message must not be empty")

    try:
        # Call the master Hybrid RAG orchestrator
        result = generate_response(msg)
        
        return ChatResponse(
            reply=result["answer"],
            sources=result.get("sources", [])
        )
    except Exception as e:
        logger.exception("Assistant chat failed: %s", e)
        raise HTTPException(status_code=500, detail="Failed to process chat message.")
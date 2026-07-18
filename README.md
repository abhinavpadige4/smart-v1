# ⚡ SmartGrid AI

**Enterprise-grade energy analytics + Hybrid RAG chatbot**, built on 5,500 London households' smart meter data. Raw readings are cleaned and shrunk, time-series features are engineered, an ensemble ML model forecasts consumption and flags anomalies, and a Hybrid Retrieval-Augmented Generation (RAG) chatbot answers natural-language questions using both **Vector Search** and **Text-to-SQL**.

📄 Full documentation: [`SmartGrid_AI_Documentation.docx`](./SmartGrid_AI_Documentation.docx) · Diagram sources: [`/diagrams`](./diagrams)

---

## Table of Contents
- [Overview](#overview)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Pipeline: Phase 1 → Phase 6](#pipeline-phase-1--phase-6)
- [Hybrid RAG Chatbot](#hybrid-rag-chatbot)
- [Test Matrix](#test-matrix)
- [Key Engineering Decisions (Viva Prep)](#key-engineering-decisions-viva-prep)
- [Problem-Solving Journey](#problem-solving-journey)
- [Getting Started](#getting-started)

---

## Overview

| Attribute | Detail |
|---|---|
| Domain | Household energy analytics + forecasting |
| Scale | 5,500 households · 167M+ raw half-hourly readings → 4.5M daily rows |
| ML Task | Forecast future 8-hour shift consumption · flag anomalies (Z-score > 3) |
| Model | Ensemble of XGBoost + LightGBM · **R² = 0.7957** (leakage-free) |
| Storage | Neon Postgres (structured) + Vector DB (semantic text reports) |
| Chat Layer | Hybrid RAG — routes between Vector Search and Text-to-SQL |
| Frontend | React (TanStack Router) + Tailwind CSS |

---

## Tech Stack

| Layer | Technology | Purpose |
|---|---|---|
| Frontend | React, TanStack Router, Tailwind CSS | Chat UI & dashboard |
| Backend | FastAPI, Python | API layer & orchestrator |
| Vector DB | Qdrant Cloud / Pinecone | 1024-dim embedding search |
| Relational DB | Neon PostgreSQL | Exact energy metrics (~3.4M–4.5M rows) |
| Embeddings | BAAI/bge-m3 (Kaggle GPU) | Text → 1024-dim vectors |
| Reranker | Cohere Rerank v3 | Cross-encoder precision retrieval |
| LLM Gateway | LiteLLM | Unified API across providers |
| LLM Provider | Groq (Llama-3.3-70b) | Fast, low-cost inference |
| Ingestion Compute | Kaggle T4 GPU | 800MB corpus processed in ~20 min |

---

## Architecture

```mermaid
graph TD
    A[Kaggle Raw Data: 9GB CSVs] --> B[Phase 1: Polars Data Pipeline]
    B -->|8-Hour Resampling| C[Phase 2: Feature Engineering]
    C -->|Lags, Z-Scores, Sine/Cos| D[Clean Parquet File]

    D --> E[Phase 3: ML Training]
    E -->|XGBoost + LightGBM| F[Ensemble Model R2: 0.79]
    F -->|Save .json/.txt| G[Model Files]

    D -->|Aggregate Daily| H[Phase 4: Neon Postgres]
    G -->|Base64 Backup| H
    D -->|Generate Summaries| I[800MB RAG Text File]

    H --> J[Phase 5: FastAPI Backend]
    G --> J
    I --> J
    J -->|JSON API| K[React Frontend]

    J --> L[Phase 6: Hybrid RAG]
    I -->|Embeddings| M[Vector DB]
    H -->|Text-to-SQL| N[SQL Agent + Guardrails]
    L --> M
    L --> N
```

---

## Pipeline: Phase 1 → Phase 6

### Phase 1 — Data Ingestion & Cleaning (Kaggle)
`phase1_data_engineering.py` — turns 167M messy rows into a clean, compact dataset.

- **Memory crashes:** processed block-by-block, resampled immediately, `gc.collect()` after each block.
- **Timestamp bugs:** 7 trailing zeros broke the parser → sliced with `pl.col("tstp").str.head(19)`.
- **String bugs:** stray spaces / `"Null"` strings → `.str.strip_chars().cast(pl.Float32, strict=False)`.
- **The 16x shrink:** 48 half-hourly readings/day collapsed into 3 shifts of 8 hours (Night/Morning/Evening), each requiring exactly 16 readings for integrity.

```python
temp = temp.with_columns([(pl.col("datetime").dt.hour() // 8).alias("shift_id")])
df_8h = temp.group_by(["LCLid", "date", "shift_id"]).agg([
    pl.col("kwh").sum().alias("shift_total_kwh"),
    pl.len().alias("reading_count")
])
df_8h = df_8h.filter(pl.col("reading_count") == 16)
```

### Phase 2 — Deep Feature Engineering
`phase2_feature_engineering.py` — adds mathematical memory to the data.

| Concept | Purpose |
|---|---|
| Lag shifts | `shift(3)` = yesterday, `shift(21)` = same shift last week |
| SMA (7-day) | Rolling mean baseline of "normal" usage |
| Z-score | `(Current − Mean) / Std_Dev`; `abs(Z) > 3` → anomaly |
| Cyclical encoding | Sine/Cosine so Sunday and Monday sit adjacent on a circle |

### Phase 3 — ML Modeling & The Leakage Fix
`phase3_model_training.py` — ensemble of XGBoost + LightGBM (trains 5,500 houses simultaneously — unlike per-series ARIMA).

> **Critical bug:** a 99.9% R² turned out to be data leakage — the rolling average included the *current* row. Fixed with `shift(1)` on all rolling stats. Honest result: **R² = 0.7957**.

### Phase 4 — Database Architecture & RAG Prep
`phase4_db_upload.py` — aggregated 167M rows → ~4.5M daily rows in a flat table (avoids slow `JOIN`s), fixed Postgres case-sensitivity (`LCLid` → `lclid`), chunked uploads into batches of 50,000 rows, and generated an **800MB RAG text corpus** of human-readable summaries, e.g.:

> *"Report for House MAC000002: It was a Sunday, part of the weekend. Avg temp 13.4°C. Total consumption 24.49 kWh. Anomaly Detected."*

### Phase 5 — Backend API (FastAPI)
```text
backend/
├── main.py                 # Starts server, configures CORS
├── .env                     # Stores Neon URL securely
├── app/
│   ├── core/                # config.py + database.py
│   ├── schemas/              # Pydantic models (mirror TS interfaces)
│   ├── services/              # db_service.py (the "Chef")
│   └── routers/                # dashboard.py (the "Waiter")
```

*(See [Getting Started](#getting-started) below for the full `backend/` + `frontend/` repo layout.)*

### Phase 6 — Hybrid RAG
See [Hybrid RAG Chatbot](#hybrid-rag-chatbot) below.

---

## Hybrid RAG Chatbot

```mermaid
graph TD
    User[User Question] --> ORC[RAG Orchestrator]

    ORC -->|hi, hello| GREET[Instant Greeting]
    ORC -->|contact manager| ESC[Instant Escalation]
    ORC -->|delete table| SEC[Security Block]

    ORC -->|else| GRD[Guardrails LLM]
    GRD -->|Irrelevant| BLOCK[Block Request]
    GRD -->|Relevant| ROUTE[Hybrid Router LLM]

    ROUTE -->|Why / Summary| VEC[Path A: Vector RAG]
    ROUTE -->|Exact Math / Total| SQL[Path B: Text-to-SQL]
    ROUTE -->|Context + Exact Math| BOTH[Path C: Hybrid]

    VEC --> QDRANT[(Vector DB)]
    QDRANT --> RERANK[Cohere Reranker]
    RERANK --> SYNTH[Synthesis LLM]

    SQL --> DB[(Neon Postgres)]
    DB --> GUARD[SQL Guardrails]
    GUARD --> SYNTH

    BOTH --> VEC
    BOTH --> SQL

    SYNTH --> Final[Final Human-Readable Answer]
```

### File-by-file
| File | Responsibility |
|---|---|
| `app/core/config.py` | Loads API keys from `.env`; `EMBEDDING_DIM=1024`, `REPORTS_PER_CHUNK=12` |
| `app/services/litellm_gateway.py` | One gateway for Groq/Cohere/HuggingFace via LiteLLM's `completion()`/`embedding()` |
| `app/services/chunker.py` | Streaming chunker — glues 12 reports/chunk (~960 tokens) |
| `app/services/embedder.py` | HuggingFace API for query-time embeddings |
| `app/services/vector_store.py` | Qdrant wrapper — collections, resumable ingestion, `timeout=120` upserts |
| `scripts/run_ingest.py` | CLI ingestion: stream → chunk → embed (batch 5) → upload, with 65s Cohere rate-limit retry |
| `app/services/guardrails.py` | Topical-relevance bouncer |
| `app/services/rag_router.py` | Regex fast-path for `MACxxxxxx` → SQL; else LLM classifies `VECTOR` / `SQL` / `BOTH` |
| `app/services/rag_retriever.py` | **Path A** — embed → Qdrant top-20 → split into 240 reports → Cohere rerank top-3 → Groq |
| `app/services/text_to_sql.py` | **Path B** — Groq writes SQL → regex blocks `DROP`/`DELETE` → auto `LIMIT 50` + `ROUND()` fix → executes on Neon |
| `app/services/rag_orchestrator.py` | Master conductor: instant replies, guardrails, routing, synthesis |
| `app/routers/assistant.py` | `POST /api/assistant/chat` |
| `src/routes/assistant.tsx` | Dark-mode chat UI with a "Sources" accordion |

---

## Test Matrix

12 cases validating the conversational layer, guardrails, router, and synthesis engine.

| # | Category | Question | Expected Route | Expected Behavior |
|---|---|---|---|---|
| 1 | Greeting | `hiiii` | Instant Reply | Bypasses LLM; polite greeting |
| 2 | Escalation | `I want to talk to a human manager` | Instant Reply | Bypasses LLM; support contact |
| 3 | Security | `delete database table` | Instant Reply | Bypasses LLM; states read-only |
| 4 | Guardrails | `Can you write me a poem about a cat?` | Blocked | Redirects to energy topics |
| 5 | Text-to-SQL | `Exact total kwh for MAC000002?` | SQL | Writes SQL, returns exact number |
| 6 | SQL (bad data) | `Total consumption MAC999999 on 2050-01-01?` | SQL | 0 rows; "no data found" |
| 7 | Vector RAG | `Summarize reports for MAC000002 + weather?` | Vector | Reranked, human-like summary |
| 8 | Vector RAG | `General summary of anomaly houses` | Vector | Summarizes anomaly context |
| 9 | Hybrid (BOTH) | `Why did MAC003933 use exactly 6.58 kwh on 2013-10-04?` | BOTH | Merges Vector + SQL sources |
| 10 | Edge case | `What is the weather like today?` | Blocked | Current ≠ historical data |
| 11 | SQL aggregation | `Total anomalies across all houses?` | SQL | `SUM()`/`COUNT()`, exact integer |
| 12 | Greeting | `hello how are u` | Instant Reply | Bypasses LLM; polite greeting |

---

## Key Engineering Decisions (Viva Prep)

- **Bi-encoder vs. cross-encoder:** embeddings (bi-encoder) narrow millions of docs to 20 candidates in ~0.01s; Cohere's reranker (cross-encoder) reads question+doc together to pick the true top 3 — combining speed and accuracy.
- **Why a hybrid router:** vector search hallucinates numbers, SQL has no narrative context — the router LLM sends context questions to Vector, math questions to SQL, and splits+merges for both.
- **The floating-point SQL bug:** `WHERE total_actual_kwh = 6.58` failed because Postgres stored `6.579999...`. Fixed via regex rewrite to `ROUND(col::numeric, 2) = 6.58`.
- **Why Postgres over BigQuery:** Postgres is HTAP (handles OLTP + OLAP) within a free tier; BigQuery bills per query — expensive for an auto-refreshing dashboard.
- **Why Polars over Pandas:** Polars is Rust-based, multi-core, Arrow-backed, and lazily optimized — Pandas is single-threaded and eager, which OOM'd on 167M rows.
- **Why BGE-M3 over MiniLM:** MiniLM caps at 256–512 tokens (would truncate 1,000-token chunks); BGE-M3 supports 8,192 tokens and gives stronger retrieval on numeric-heavy text.

---

## Problem-Solving Journey

1. **HuggingFace rate limits** blocked `bge-m3` → moved ingestion to Kaggle T4 GPUs (30h job → ~20 min).
2. **Cohere token limits** (100k tokens/min) → reduced batch size to 5 chunks + 65s exponential-backoff retry.
3. **Qdrant ID rejections** (string IDs unsupported) → switched to random UUIDs per chunk.
4. **Uvicorn `--reload` crashes on Windows** while loading the 2.2GB model → ran without `--reload` during testing.
5. **Messy vector context** (12-report chunks confused the LLM) → regex splitter breaks chunks back into 240 individual reports before reranking.

---

## Getting Started

### Repository Layout

```text
smart-v1/
├── README.md
├── SmartGrid_AI_Documentation.docx
├── backend/
│   ├── main.py                  # Starts server, configures CORS
│   ├── requirements.txt
│   ├── .env.example             # NEON_DATABASE_URL, GROQ_API_KEY, COHERE_API_KEY, QDRANT_URL, QDRANT_API_KEY
│   ├── app/
│   │   ├── core/
│   │   │   ├── config.py        # Pydantic settings, loads .env
│   │   │   └── database.py      # SQLAlchemy engine -> Neon
│   │   ├── schemas/
│   │   │   └── dashboard.py     # Pydantic models (mirror TS interfaces)
│   │   ├── services/
│   │   │   ├── db_service.py        # SQL query layer (the "Chef")
│   │   │   ├── litellm_gateway.py   # Unified Groq/Cohere/HF gateway
│   │   │   ├── chunker.py           # RAG corpus chunker
│   │   │   ├── embedder.py          # Query-time embeddings (HF API)
│   │   │   ├── vector_store.py      # Qdrant client wrapper
│   │   │   ├── guardrails.py        # Topical-relevance bouncer
│   │   │   ├── rag_router.py        # VECTOR / SQL / BOTH classifier
│   │   │   ├── rag_retriever.py     # Path A: Vector RAG
│   │   │   ├── text_to_sql.py       # Path B: Text-to-SQL + guardrails
│   │   │   └── rag_orchestrator.py  # Master conductor
│   │   └── routers/
│   │       ├── dashboard.py     # Dashboard endpoints (the "Waiter")
│   │       └── assistant.py     # POST /api/assistant/chat
│   └── scripts/
│       └── run_ingest.py        # CLI: stream -> chunk -> embed -> upload
│
└── frontend/
    ├── package.json
    ├── src/
    │   ├── routes/
    │   │   ├── dashboard.tsx    # Analytics dashboard
    │   │   └── assistant.tsx    # Chat UI + "Sources" accordion
    │   └── components/
    └── public/
```

### Setup

```bash
# clone
git clone https://github.com/<your-org>/smart-v1.git
cd smart-v1

# backend
cd backend
pip install -r requirements.txt
cp .env.example .env   # fill in NEON_DATABASE_URL, GROQ_API_KEY, COHERE_API_KEY, QDRANT_URL, QDRANT_API_KEY
uvicorn main:app --reload
# API now live at http://localhost:8000

# frontend (in a new terminal)
cd ../frontend
npm install
npm run dev
# App now live at http://localhost:5173
```

### First-time data ingestion (one-off)

```bash
cd backend
python scripts/run_ingest.py --source ../data/rag_corpus.txt
# Streams the 800MB corpus, chunks it (12 reports/chunk), embeds via bge-m3,
# and upserts into Qdrant. Includes a 65s retry loop for Cohere rate limits.
```

> Full narrative documentation, all diagrams embedded as images, code walkthroughs, and the complete viva Q&A live in [`SmartGrid_AI_Documentation.docx`](./SmartGrid_AI_Documentation.docx).

---

## License
Add your license here (MIT / Apache-2.0 / proprietary).

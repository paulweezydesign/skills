# Knowledge Base RAG Agent

Mastra-powered knowledge base agent with OpenRouter for chat and embeddings, MongoDB for persistence + vector search, and a Next.js + Tailwind + shadcn/ui frontend.

## Stack

- Mastra (TypeScript agent framework)
- OpenRouter (LLM + embeddings)
- MongoDB Atlas (documents + vector search)
- Next.js App Router + Tailwind + shadcn/ui
- DuckDuckGo web search grounding

## Setup

1. Install deps:
   ```bash
   npm install
   ```
2. Add environment variables in `.env.local`:
   ```bash
   OPENROUTER_API_KEY=...
   MONGODB_URI=...
   MONGODB_DB=knowledge_base
   OPENROUTER_CHAT_MODEL=openrouter/google/gemini-2.0-flash-001
   OPENROUTER_EMBED_MODEL=openai/text-embedding-3-small
   EMBEDDING_DIMENSIONS=1536
   VECTOR_INDEX_NAME=kb_chunks_vector
   OPENROUTER_REFERER=http://localhost:3000
   OPENROUTER_TITLE=Knowledge Base RAG Agent
   ```
3. Create the vector index in Atlas (optional if auto-create succeeds):
   ```bash
   npm run setup:vector-index
   ```
4. Run the app:
   ```bash
   npm run dev
   ```

## Usage

- Upload files on the Upload tab (PDF, Markdown, JS, CSS, HTML, TXT, JSON, Python, WEBP, JPEG/JPG).
- Scrape a single page or crawl a site from the Scrape tab.
- Use Search for raw vector results or Ask for agent responses with grounding.

## API Endpoints

- `POST /api/ingest/upload` (multipart form `files`)
- `POST /api/ingest/scrape` (`{ url, mode, maxPages, maxDepth, sameOrigin }`)
- `POST /api/search` (`{ query, topK }`)
- `POST /api/query` (`{ query }`)

## Notes

- Uploaded binaries are stored in MongoDB GridFS.
- Text is chunked and embedded for vector search.
- The agent calls `kb_search` first and falls back to `web_search` when needed.

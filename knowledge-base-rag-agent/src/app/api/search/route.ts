import { NextResponse } from "next/server";
import { embedText } from "@/lib/embeddings";
import { vectorSearch } from "@/lib/vector-store";

export const runtime = "nodejs";

type SearchPayload = {
  query?: string;
  topK?: number;
};

export async function POST(request: Request) {
  const payload = (await request.json()) as SearchPayload;

  if (!payload.query) {
    return NextResponse.json(
      { error: "A query field is required." },
      { status: 400 },
    );
  }

  const embedding = await embedText(payload.query);
  if (!embedding.length) {
    return NextResponse.json(
      { error: "Unable to embed query." },
      { status: 500 },
    );
  }

  const results = await vectorSearch(embedding, payload.topK ?? 6);
  return NextResponse.json({ results });
}

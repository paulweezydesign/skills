import { NextResponse } from "next/server";
import { getRagAgent } from "@/lib/mastra/agent";

export const runtime = "nodejs";

type QueryPayload = {
  query?: string;
};

export async function POST(request: Request) {
  const payload = (await request.json()) as QueryPayload;

  if (!payload.query) {
    return NextResponse.json(
      { error: "A query field is required." },
      { status: 400 },
    );
  }

  const agent = getRagAgent();
  const output = await agent.generate([
    {
      role: "user",
      content: payload.query,
    },
  ]);

  const answer = await output.text;
  const toolResults = await output.toolResults;

  const kbSources = toolResults
    .filter((item) => item.payload.toolName === "kb_search")
    .flatMap((item) => item.payload.result as unknown[]);

  const webSources = toolResults
    .filter((item) => item.payload.toolName === "web_search")
    .flatMap((item) => item.payload.result as unknown[]);

  return NextResponse.json({
    answer,
    sources: {
      knowledgeBase: kbSources,
      web: webSources,
    },
  });
}

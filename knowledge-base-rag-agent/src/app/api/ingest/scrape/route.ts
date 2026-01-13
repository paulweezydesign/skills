import { NextResponse } from "next/server";
import { ingestScrapedPage } from "@/lib/ingest";
import { scrapeSinglePage, scrapeSite } from "@/lib/scrape";

export const runtime = "nodejs";

type ScrapePayload = {
  url?: string;
  mode?: "single" | "site";
  maxPages?: number;
  maxDepth?: number;
  sameOrigin?: boolean;
  stream?: boolean;
};

export async function POST(request: Request) {
  const payload = (await request.json()) as ScrapePayload;

  if (!payload.url) {
    return NextResponse.json(
      { error: "A url field is required." },
      { status: 400 },
    );
  }

  const mode = payload.mode ?? "single";
  const maxPages = payload.maxPages;
  const maxDepth = payload.maxDepth;
  const sameOrigin = payload.sameOrigin ?? true;
  const shouldStream = payload.stream === true;

  if (!shouldStream) {
    const pages =
      mode === "site"
        ? await scrapeSite({
            startUrl: payload.url,
            maxPages,
            maxDepth,
            sameOrigin,
          })
        : [await scrapeSinglePage(payload.url)];

    const results = await Promise.allSettled(pages.map(ingestScrapedPage));
    const formatted = results.map((result, index) => {
      const url = pages[index]?.url ?? payload.url;
      if (result.status === "fulfilled") {
        return { url, ...result.value };
      }
      return {
        url,
        error: result.reason?.message ?? "Scrape ingestion failed.",
      };
    });

    return NextResponse.json({
      mode,
      pageCount: pages.length,
      results: formatted,
    });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(data)}\n`));
      };

      try {
        if (mode === "site") {
          const pages = await scrapeSite({
            startUrl: payload.url,
            maxPages,
            maxDepth,
            sameOrigin,
            onProgress: (progress) => {
              send({ type: "progress", ...progress });
            },
          });

          const results = await Promise.allSettled(pages.map(ingestScrapedPage));
          const formatted = results.map((result, index) => {
            const url = pages[index]?.url ?? payload.url;
            if (result.status === "fulfilled") {
              return { url, ...result.value };
            }
            return {
              url,
              error: result.reason?.message ?? "Scrape ingestion failed.",
            };
          });

          send({
            type: "complete",
            mode,
            pageCount: pages.length,
            maxPages: Number.isFinite(maxPages) ? maxPages : undefined,
            results: formatted,
          });
        } else {
          const page = await scrapeSinglePage(payload.url);
          const result = await ingestScrapedPage(page);
          send({
            type: "complete",
            mode,
            pageCount: 1,
            maxPages: 1,
            results: [{ url: page.url, ...result }],
          });
        }
      } catch (error) {
        send({
          type: "error",
          message: error instanceof Error ? error.message : "Scrape failed.",
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

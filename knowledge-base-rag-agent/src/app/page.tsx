"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

const ACCEPTED_FILES =
  ".pdf,.md,.markdown,.js,.css,.html,.htm,.txt,.text,.json,.py,.webp,.jpeg,.jpg";

type UploadResult = {
  filename: string;
  documentId?: string;
  chunkCount?: number;
  skipped?: boolean;
  warnings?: string[];
  error?: string;
};

type ScrapeResult = {
  url: string;
  documentId?: string;
  chunkCount?: number;
  skipped?: boolean;
  warnings?: string[];
  error?: string;
};

type ScrapeProgress = {
  processed: number;
  remaining: number;
  maxPages?: number;
  currentUrl?: string;
};

type ScrapeStreamEvent =
  | {
      type: "progress";
      processed: number;
      remaining: number;
      maxPages?: number;
      currentUrl?: string;
    }
  | {
      type: "complete";
      pageCount: number;
      results: ScrapeResult[];
      maxPages?: number;
    }
  | {
      type: "error";
      message: string;
    };

type SearchResult = {
  id: string;
  text: string;
  score: number;
  metadata?: {
    source?: string;
    filename?: string;
    url?: string;
    title?: string;
  };
};

type WebSource = {
  title: string;
  url: string;
  snippet: string;
};

type QuerySources = {
  knowledgeBase: SearchResult[];
  web: WebSource[];
};

const stack = [
  "Mastra",
  "OpenRouter",
  "MongoDB",
  "DuckDuckGo",
  "Next.js",
  "Tailwind",
  "shadcn/ui",
];

function parseOptionalNumber(value: string) {
  if (!value) {
    return undefined;
  }
  const parsed = Number(value);
  if (Number.isNaN(parsed) || parsed <= 0) {
    return undefined;
  }
  return parsed;
}

function truncateText(text: string, maxLength = 320) {
  if (text.length <= maxLength) {
    return text;
  }
  return `${text.slice(0, maxLength)}...`;
}

export default function Home() {
  const [selectedFiles, setSelectedFiles] = useState<FileList | null>(null);
  const [uploadResults, setUploadResults] = useState<UploadResult[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [scrapeUrl, setScrapeUrl] = useState("");
  const [scrapeMode, setScrapeMode] = useState<"single" | "site">("single");
  const [scrapeMaxPages, setScrapeMaxPages] = useState("");
  const [scrapeMaxDepth, setScrapeMaxDepth] = useState("");
  const [scrapeSameOrigin, setScrapeSameOrigin] = useState(true);
  const [scrapeResults, setScrapeResults] = useState<ScrapeResult[]>([]);
  const [scrapeProgress, setScrapeProgress] = useState<ScrapeProgress | null>(
    null,
  );
  const [scraping, setScraping] = useState(false);
  const [scrapeError, setScrapeError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [sources, setSources] = useState<QuerySources>({
    knowledgeBase: [],
    web: [],
  });
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);

  const handleUpload = async (event: React.FormEvent) => {
    event.preventDefault();
    setUploadError(null);

    if (!selectedFiles || selectedFiles.length === 0) {
      setUploadError("Select at least one file to ingest.");
      return;
    }

    setUploading(true);

    try {
      const formData = new FormData();
      Array.from(selectedFiles).forEach((file) => {
        formData.append("files", file);
      });

      const response = await fetch("/api/ingest/upload", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error("Upload failed.");
      }

      const data = (await response.json()) as { results?: UploadResult[] };
      setUploadResults(data.results ?? []);
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleScrape = async (event: React.FormEvent) => {
    event.preventDefault();
    setScrapeError(null);
    setScrapeProgress(null);
    setScrapeResults([]);

    if (!scrapeUrl.trim()) {
      setScrapeError("Enter a URL to scrape.");
      return;
    }

    setScraping(true);

    try {
      const maxPages = parseOptionalNumber(scrapeMaxPages);
      const maxDepth = parseOptionalNumber(scrapeMaxDepth);
      const payload = {
        url: scrapeUrl.trim(),
        mode: scrapeMode,
        maxPages,
        maxDepth,
        sameOrigin: scrapeSameOrigin,
        stream: true,
      };

      const response = await fetch("/api/ingest/scrape", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        throw new Error("Scrape failed.");
      }

      const contentType = response.headers.get("content-type") ?? "";
      if (contentType.includes("application/x-ndjson")) {
        const reader = response.body?.getReader();
        if (!reader) {
          throw new Error("Scrape stream unavailable.");
        }

        const decoder = new TextDecoder();
        let buffer = "";
        let sawComplete = false;
        let sawError = false;

        const handleEvent = (event: ScrapeStreamEvent) => {
          if (event.type === "progress") {
            setScrapeProgress({
              processed: event.processed,
              remaining: event.remaining,
              maxPages: event.maxPages,
              currentUrl: event.currentUrl,
            });
            return;
          }
          if (event.type === "complete") {
            setScrapeResults(event.results ?? []);
            setScrapeProgress({
              processed: event.pageCount ?? event.results?.length ?? 0,
              remaining: 0,
              maxPages: event.maxPages,
            });
            sawComplete = true;
            return;
          }
          if (event.type === "error") {
            sawError = true;
            setScrapeError(event.message ?? "Scrape failed.");
          }
        };

        while (true) {
          const { value, done } = await reader.read();
          if (done) {
            break;
          }
          buffer += decoder.decode(value, { stream: true });
          let newlineIndex = buffer.indexOf("\n");
          while (newlineIndex >= 0) {
            const line = buffer.slice(0, newlineIndex).trim();
            buffer = buffer.slice(newlineIndex + 1);
            if (line) {
              try {
                handleEvent(JSON.parse(line) as ScrapeStreamEvent);
              } catch {
                // Ignore malformed progress lines.
              }
            }
            newlineIndex = buffer.indexOf("\n");
          }
        }

        const trailing = buffer.trim();
        if (trailing) {
          try {
            handleEvent(JSON.parse(trailing) as ScrapeStreamEvent);
          } catch {
            // Ignore malformed trailing line.
          }
        }

        if (!sawComplete && !sawError) {
          setScrapeError("Scrape stream closed unexpectedly.");
        }
      } else {
        const data = (await response.json()) as { results?: ScrapeResult[] };
        setScrapeResults(data.results ?? []);
        setScrapeProgress({
          processed: data.results?.length ?? 0,
          remaining: 0,
          maxPages,
        });
      }
    } catch (error) {
      setScrapeError(error instanceof Error ? error.message : "Scrape failed.");
    } finally {
      setScraping(false);
    }
  };

  const handleSearch = async (event: React.FormEvent) => {
    event.preventDefault();
    setSearchError(null);

    if (!searchQuery.trim()) {
      setSearchError("Enter a search query.");
      return;
    }

    setSearching(true);

    try {
      const response = await fetch("/api/search", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ query: searchQuery.trim(), topK: 6 }),
      });

      if (!response.ok) {
        throw new Error("Search failed.");
      }

      const data = (await response.json()) as { results?: SearchResult[] };
      setSearchResults(data.results ?? []);
    } catch (error) {
      setSearchError(error instanceof Error ? error.message : "Search failed.");
    } finally {
      setSearching(false);
    }
  };

  const handleAsk = async (event: React.FormEvent) => {
    event.preventDefault();
    setAskError(null);

    if (!question.trim()) {
      setAskError("Enter a question for the agent.");
      return;
    }

    setAsking(true);

    try {
      const response = await fetch("/api/query", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ query: question.trim() }),
      });

      if (!response.ok) {
        throw new Error("Query failed.");
      }

      const data = (await response.json()) as {
        answer?: string;
        sources?: QuerySources;
      };

      setAnswer(data.answer ?? "");
      setSources(
        data.sources ?? {
          knowledgeBase: [],
          web: [],
        },
      );
    } catch (error) {
      setAskError(error instanceof Error ? error.message : "Query failed.");
    } finally {
      setAsking(false);
    }
  };

  const showScrapeProgress =
    scrapeMode === "site" && (scraping || scrapeProgress !== null);
  const scrapeProgressPercent =
    scrapeProgress?.maxPages && scrapeProgress.maxPages > 0
      ? Math.min(
          (scrapeProgress.processed / scrapeProgress.maxPages) * 100,
          100,
        )
      : null;

  return (
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-br from-[#f8efe2] via-[#f6f1e9] to-[#e6f2ef] text-foreground">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -top-24 right-[-10%] h-72 w-72 rounded-full bg-[radial-gradient(circle_at_center,rgba(248,184,97,0.65),transparent_70%)] blur-3xl" />
        <div className="absolute bottom-[-20%] left-[-10%] h-96 w-96 rounded-full bg-[radial-gradient(circle_at_center,rgba(61,164,140,0.35),transparent_70%)] blur-3xl" />
        <div className="absolute inset-0 bg-[linear-gradient(120deg,rgba(255,255,255,0.35),transparent_35%,rgba(255,255,255,0.2))]" />
      </div>

      <div className="relative mx-auto flex min-h-screen max-w-6xl flex-col gap-12 px-6 py-16">
        <header className="grid gap-6">
          <div className="flex flex-wrap items-center gap-3">
            {stack.map((item) => (
              <Badge key={item} variant="secondary" className="px-3 py-1">
                {item}
              </Badge>
            ))}
          </div>
          <div className="grid gap-4">
            <h1 className="max-w-3xl text-4xl font-semibold leading-tight text-[#2f2b26] md:text-5xl font-[var(--font-display)]">
              Knowledge base control room for RAG, ingestion, and grounded answers.
            </h1>
            <p className="max-w-2xl text-base text-muted-foreground">
              Upload docs, crawl sites, and interrogate your knowledge base through a
              Mastra-powered agent with OpenRouter embeddings, MongoDB storage, and
              DuckDuckGo grounding.
            </p>
          </div>
        </header>

        <div className="grid gap-8 lg:grid-cols-[1.05fr_0.95fr]">
          <section className="grid gap-6">
            <Card className="border border-white/60 bg-white/80 backdrop-blur">
              <CardHeader>
                <CardTitle className="text-xl font-[var(--font-display)]">
                  Pipeline snapshot
                </CardTitle>
                <CardDescription>
                  End-to-end flow from ingestion to grounded responses.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4">
                <div className="grid gap-3 rounded-2xl border border-amber-200/50 bg-amber-50/60 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">Ingestion</span>
                    <Badge>MongoDB</Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Files and scraped pages are stored in GridFS and indexed into
                    vector chunks.
                  </p>
                </div>
                <div className="grid gap-3 rounded-2xl border border-emerald-200/60 bg-emerald-50/50 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">Retrieval</span>
                    <Badge>Vector Search</Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Semantic search hits top knowledge base passages for grounding.
                  </p>
                </div>
                <div className="grid gap-3 rounded-2xl border border-slate-200/60 bg-white/70 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">Answering</span>
                    <Badge>Mastra Agent</Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    The agent calls KB search first, then DuckDuckGo if context
                    is thin.
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="border border-white/60 bg-white/80 backdrop-blur">
              <CardHeader>
                <CardTitle className="text-xl font-[var(--font-display)]">
                  Supported inputs
                </CardTitle>
                <CardDescription>
                  Accepts documentation, code, and media for storage.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2 text-sm">
                {[
                  "PDF",
                  "Markdown",
                  "JavaScript",
                  "CSS",
                  "HTML",
                  "Plaintext",
                  "JSON",
                  "Python",
                  "WEBP",
                  "JPEG",
                  "JPG",
                ].map((type) => (
                  <Badge key={type} variant="outline" className="px-3 py-1">
                    {type}
                  </Badge>
                ))}
              </CardContent>
            </Card>
          </section>

          <section>
            <Tabs defaultValue="upload" className="w-full">
              <TabsList className="grid w-full grid-cols-4">
                <TabsTrigger value="upload">Upload</TabsTrigger>
                <TabsTrigger value="scrape">Scrape</TabsTrigger>
                <TabsTrigger value="search">Search</TabsTrigger>
                <TabsTrigger value="ask">Ask</TabsTrigger>
              </TabsList>

              <TabsContent value="upload">
                <Card className="border border-white/70 bg-white/85 backdrop-blur">
                  <CardHeader>
                    <CardTitle>Upload files</CardTitle>
                    <CardDescription>
                      Store files in MongoDB and embed extracted text.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <form onSubmit={handleUpload} className="grid gap-4">
                      <div className="grid gap-2">
                        <Label htmlFor="file-upload">Select files</Label>
                        <Input
                          id="file-upload"
                          type="file"
                          multiple
                          accept={ACCEPTED_FILES}
                          onChange={(event) =>
                            setSelectedFiles(event.target.files)
                          }
                        />
                      </div>
                      {uploadError ? (
                        <p className="text-sm text-destructive">{uploadError}</p>
                      ) : null}
                      <Button type="submit" disabled={uploading}>
                        {uploading ? "Uploading..." : "Upload and ingest"}
                      </Button>
                    </form>

                    <div className="mt-6 grid gap-3">
                      {uploadResults.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                          Upload results will show here.
                        </p>
                      ) : (
                        uploadResults.map((result) => (
                          <div
                            key={result.filename}
                            className="rounded-xl border border-slate-200/70 bg-white/70 p-3"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <p className="text-sm font-medium">
                                  {result.filename}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {result.chunkCount ?? 0} chunks
                                </p>
                              </div>
                              <Badge variant={result.error ? "destructive" : "secondary"}>
                                {result.error
                                  ? "error"
                                  : result.skipped
                                    ? "skipped"
                                    : "ingested"}
                              </Badge>
                            </div>
                            {result.error ? (
                              <p className="mt-2 text-xs text-destructive">
                                {result.error}
                              </p>
                            ) : null}
                            {result.warnings?.length ? (
                              <p className="mt-2 text-xs text-muted-foreground">
                                {result.warnings.join(" ")}
                              </p>
                            ) : null}
                          </div>
                        ))
                      )}
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="scrape">
                <Card className="border border-white/70 bg-white/85 backdrop-blur">
                  <CardHeader>
                    <CardTitle>Scrape and ingest</CardTitle>
                    <CardDescription>
                      Crawl a page or site and store extracted text.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <form onSubmit={handleScrape} className="grid gap-4">
                      <div className="grid gap-2">
                        <Label htmlFor="scrape-url">URL</Label>
                        <Input
                          id="scrape-url"
                          placeholder="https://example.com/docs"
                          value={scrapeUrl}
                          onChange={(event) => setScrapeUrl(event.target.value)}
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label>Mode</Label>
                        <Select
                          value={scrapeMode}
                          onValueChange={(value) =>
                            setScrapeMode(value as "single" | "site")
                          }
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select mode" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="single">Single page</SelectItem>
                            <SelectItem value="site">Site crawl</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2">
                          <Label htmlFor="max-pages">Max pages (optional)</Label>
                          <Input
                            id="max-pages"
                            inputMode="numeric"
                            placeholder="Unlimited"
                            value={scrapeMaxPages}
                            onChange={(event) =>
                              setScrapeMaxPages(event.target.value)
                            }
                          />
                        </div>
                        <div className="grid gap-2">
                          <Label htmlFor="max-depth">Max depth (optional)</Label>
                          <Input
                            id="max-depth"
                            inputMode="numeric"
                            placeholder="Unlimited"
                            value={scrapeMaxDepth}
                            onChange={(event) =>
                              setScrapeMaxDepth(event.target.value)
                            }
                          />
                        </div>
                      </div>
                      <label className="flex items-center gap-2 text-sm text-muted-foreground">
                        <input
                          type="checkbox"
                          checked={scrapeSameOrigin}
                          onChange={(event) =>
                            setScrapeSameOrigin(event.target.checked)
                          }
                        />
                        Stay on the same origin
                      </label>
                      {scrapeError ? (
                        <p className="text-sm text-destructive">{scrapeError}</p>
                      ) : null}
                      <Button type="submit" disabled={scraping}>
                        {scraping ? "Scraping..." : "Scrape and ingest"}
                      </Button>
                    </form>

                    {showScrapeProgress ? (
                      <div className="mt-6 rounded-xl border border-slate-200/70 bg-white/70 p-3">
                        <div className="flex items-center justify-between gap-3">
                          <p className="text-sm font-medium">Crawl progress</p>
                          <Badge variant="outline">
                            {scraping ? "in progress" : "done"}
                          </Badge>
                        </div>
                        <p className="mt-2 text-sm text-muted-foreground">
                          {scrapeProgress
                            ? `${scrapeProgress.processed} done · ${scrapeProgress.remaining} left${
                                scrapeProgress.maxPages
                                  ? ` (cap ${scrapeProgress.maxPages})`
                                  : ""
                              }`
                            : "Preparing crawl..."}
                        </p>
                        {scrapeProgressPercent !== null ? (
                          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-200/70">
                            <div
                              className="h-full rounded-full bg-emerald-500 transition-all"
                              style={{ width: `${scrapeProgressPercent}%` }}
                            />
                          </div>
                        ) : null}
                      </div>
                    ) : null}

                    <div className="mt-6 grid gap-3">
                      {scrapeResults.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                          Scrape results will show here.
                        </p>
                      ) : (
                        scrapeResults.map((result) => (
                          <div
                            key={result.url}
                            className="rounded-xl border border-slate-200/70 bg-white/70 p-3"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <p className="text-sm font-medium">
                                  {result.url}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {result.chunkCount ?? 0} chunks
                                </p>
                              </div>
                              <Badge variant={result.error ? "destructive" : "secondary"}>
                                {result.error
                                  ? "error"
                                  : result.skipped
                                    ? "skipped"
                                    : "ingested"}
                              </Badge>
                            </div>
                            {result.error ? (
                              <p className="mt-2 text-xs text-destructive">
                                {result.error}
                              </p>
                            ) : null}
                            {result.warnings?.length ? (
                              <p className="mt-2 text-xs text-muted-foreground">
                                {result.warnings.join(" ")}
                              </p>
                            ) : null}
                          </div>
                        ))
                      )}
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="search">
                <Card className="border border-white/70 bg-white/85 backdrop-blur">
                  <CardHeader>
                    <CardTitle>Search the knowledge base</CardTitle>
                    <CardDescription>
                      Run a vector search against stored chunks.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <form onSubmit={handleSearch} className="grid gap-4">
                      <div className="grid gap-2">
                        <Label htmlFor="search-query">Query</Label>
                        <Input
                          id="search-query"
                          placeholder="Search your indexed knowledge"
                          value={searchQuery}
                          onChange={(event) => setSearchQuery(event.target.value)}
                        />
                      </div>
                      {searchError ? (
                        <p className="text-sm text-destructive">{searchError}</p>
                      ) : null}
                      <Button type="submit" disabled={searching}>
                        {searching ? "Searching..." : "Search"}
                      </Button>
                    </form>

                    <div className="mt-6 grid gap-3">
                      {searchResults.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                          Search results will show here.
                        </p>
                      ) : (
                        searchResults.map((result) => (
                          <div
                            key={result.id}
                            className="rounded-xl border border-slate-200/70 bg-white/70 p-3"
                          >
                            <div className="flex items-center justify-between gap-3">
                              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                                Score {result.score.toFixed(3)}
                              </p>
                              <Badge variant="outline">
                                {result.metadata?.source ?? "kb"}
                              </Badge>
                            </div>
                            <p className="mt-2 text-sm text-slate-700">
                              {truncateText(result.text)}
                            </p>
                            <p className="mt-2 text-xs text-muted-foreground">
                              {result.metadata?.title ||
                                result.metadata?.filename ||
                                result.metadata?.url ||
                                "Untitled source"}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="ask">
                <Card className="border border-white/70 bg-white/85 backdrop-blur">
                  <CardHeader>
                    <CardTitle>Ask the agent</CardTitle>
                    <CardDescription>
                      RAG responses with KB and web grounding.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <form onSubmit={handleAsk} className="grid gap-4">
                      <div className="grid gap-2">
                        <Label htmlFor="agent-question">Question</Label>
                        <Textarea
                          id="agent-question"
                          placeholder="Ask about your docs or site content"
                          value={question}
                          onChange={(event) => setQuestion(event.target.value)}
                          rows={4}
                        />
                      </div>
                      {askError ? (
                        <p className="text-sm text-destructive">{askError}</p>
                      ) : null}
                      <Button type="submit" disabled={asking}>
                        {asking ? "Thinking..." : "Ask"}
                      </Button>
                    </form>

                    <div className="mt-6 grid gap-4">
                      {answer ? (
                        <div className="rounded-2xl border border-emerald-200/60 bg-emerald-50/40 p-4">
                          <p className="text-sm text-emerald-950">{answer}</p>
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          Answers will appear here.
                        </p>
                      )}

                      {sources.knowledgeBase.length > 0 || sources.web.length > 0 ? (
                        <div className="grid gap-3">
                          <p className="text-xs uppercase tracking-wide text-muted-foreground">
                            Sources
                          </p>
                          {sources.knowledgeBase.map((source, index) => (
                            <div
                              key={`${source.id}-${index}`}
                              className="rounded-xl border border-slate-200/70 bg-white/70 p-3"
                            >
                              <div className="flex items-center justify-between">
                                <p className="text-xs text-muted-foreground">
                                  KB score {source.score.toFixed(3)}
                                </p>
                                <Badge variant="outline">knowledge base</Badge>
                              </div>
                              <p className="mt-2 text-sm text-slate-700">
                                {truncateText(source.text)}
                              </p>
                              <p className="mt-2 text-xs text-muted-foreground">
                                {source.metadata?.title ||
                                  source.metadata?.filename ||
                                  source.metadata?.url ||
                                  "Untitled source"}
                              </p>
                            </div>
                          ))}
                          {sources.web.map((source, index) => (
                            <div
                              key={`${source.url}-${index}`}
                              className="rounded-xl border border-amber-200/60 bg-amber-50/50 p-3"
                            >
                              <div className="flex items-center justify-between">
                                <p className="text-xs text-muted-foreground">
                                  {source.title}
                                </p>
                                <Badge variant="outline">web</Badge>
                              </div>
                              <p className="mt-2 text-sm text-slate-700">
                                {source.snippet}
                              </p>
                              <a
                                className="mt-2 block text-xs text-amber-800 underline"
                                href={source.url}
                                target="_blank"
                                rel="noreferrer"
                              >
                                {source.url}
                              </a>
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          </section>
        </div>
      </div>
    </div>
  );
}

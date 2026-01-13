import { NextResponse } from "next/server";
import { ingestUploadFile } from "@/lib/ingest";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const formData = await request.formData();
  const files = formData
    .getAll("files")
    .filter((item): item is File => item instanceof File);

  if (files.length === 0) {
    return NextResponse.json(
      { error: "No files were provided." },
      { status: 400 },
    );
  }

  const results = await Promise.allSettled(files.map(ingestUploadFile));
  const formatted = results.map((result, index) => {
    const filename = files[index]?.name ?? `file-${index + 1}`;
    if (result.status === "fulfilled") {
      return { filename, ...result.value };
    }
    return {
      filename,
      error: result.reason?.message ?? "Upload failed.",
    };
  });

  return NextResponse.json({ results: formatted });
}

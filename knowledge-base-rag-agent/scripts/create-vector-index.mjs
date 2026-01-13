import process from "node:process";
import { MongoClient } from "mongodb";

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB ?? "knowledge_base";
const indexName = process.env.VECTOR_INDEX_NAME ?? "kb_chunks_vector";
const dimensions = Number(process.env.EMBEDDING_DIMENSIONS ?? "1536");

if (!uri) {
  console.error("MONGODB_URI is not set.");
  process.exit(1);
}

if (!dimensions || Number.isNaN(dimensions)) {
  console.error("EMBEDDING_DIMENSIONS must be set to a valid number.");
  process.exit(1);
}

const client = new MongoClient(uri);

try {
  await client.connect();
  const db = client.db(dbName);

  const hasChunksCollection = await db
    .listCollections({ name: "chunks" }, { nameOnly: true })
    .hasNext();
  if (!hasChunksCollection) {
    await db.createCollection("chunks");
    console.log("Created collection 'chunks'.");
  }

  const collection = db.collection("chunks");

  const existing = await collection.listSearchIndexes().toArray();
  if (existing.some((index) => index.name === indexName)) {
    console.log(`Search index '${indexName}' already exists.`);
    process.exit(0);
  }

  await collection.createSearchIndex({
    name: indexName,
    definition: {
      mappings: {
        dynamic: true,
        fields: {
          embedding: {
            type: "vector",
            dimensions,
            similarity: "cosine",
          },
        },
      },
    },
  });

  console.log(`Created search index '${indexName}' with ${dimensions} dims.`);
} finally {
  await client.close();
}

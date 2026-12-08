import { env } from "../config/env.js";

export async function embedTexts(texts, { fetchImpl = fetch, baseUrl = env.EMBEDDING_SERVICE_URL } = {}) {
  if (!Array.isArray(texts) || texts.length === 0) {
    throw new Error("At least one text is required for embedding");
  }

  const response = await fetchImpl(`${baseUrl}/embed`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ texts })
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Embedding service error (${response.status}): ${detail}`);
  }

  const payload = await response.json();
  if (!Array.isArray(payload.embeddings)) {
    throw new Error("Embedding service returned an invalid payload");
  }

  return payload.embeddings;
}

export function embeddingToPgVector(embedding) {
  return `[${embedding.join(",")}]`;
}
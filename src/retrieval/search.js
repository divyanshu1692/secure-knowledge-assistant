import { pool } from "../db/pool.js";
import { embedTexts, embeddingToPgVector } from "./embeddings.js";
import { rerankSections } from "./rerank.js";

export async function searchKnowledge({
  readerTeamId,
  query,
  candidateLimit = 20,
  limit = 5,
  embed = embedTexts
}) {
  const trimmed = query.trim();
  if (!trimmed) {
    return [];
  }

  const [queryEmbedding] = await embed([trimmed]);
  const vector = embeddingToPgVector(queryEmbedding);

  const result = await pool.query(
    `SELECT sections.id,
            sections.section_key,
            sections.heading,
            sections.content,
            sections.ordinal,
            documents.id AS document_id,
            documents.title AS document_title,
            documents.source_path,
            documents.version,
            documents.document_date,
            owner.slug AS document_team_slug,
            (sections.embedding <=> $2::vector) AS distance
     FROM sections
     JOIN documents ON documents.id = sections.document_id
     JOIN teams AS owner ON owner.id = documents.team_id
     JOIN team_document_access AS access
       ON access.document_team_id = documents.team_id
      AND access.team_id = $1
     WHERE sections.embedding IS NOT NULL
     ORDER BY sections.embedding <=> $2::vector
     LIMIT $3`,
    [readerTeamId, vector, candidateLimit]
  );

  return rerankSections(trimmed, result.rows, { limit });
}
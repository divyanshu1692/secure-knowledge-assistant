import { listReadableDocuments } from "./access.js";
import { searchKnowledge } from "../retrieval/search.js";
import { pool } from "../db/pool.js";

export async function listSources(readerTeamId) {
  const documents = await listReadableDocuments(readerTeamId);
  return documents.map((document) => ({
    id: document.id,
    title: document.title,
    sourcePath: document.source_path,
    version: document.version,
    documentDate: document.document_date,
    teamSlug: document.team_slug
  }));
}

export async function getDocumentSection(readerTeamId, { sourcePath, sectionKey }) {
  const result = await pool.query(
    `SELECT sections.section_key,
            sections.heading,
            sections.content,
            sections.ordinal,
            documents.title,
            documents.source_path,
            documents.version,
            documents.document_date,
            owner.slug AS document_team_slug
     FROM sections
     JOIN documents ON documents.id = sections.document_id
     JOIN teams AS owner ON owner.id = documents.team_id
     JOIN team_document_access AS access
       ON access.document_team_id = documents.team_id
      AND access.team_id = $1
     WHERE documents.source_path = $2
       AND sections.section_key = $3`,
    [readerTeamId, sourcePath, sectionKey]
  );

  if (result.rowCount === 0) {
    return null;
  }

  const row = result.rows[0];
  return {
    sectionKey: row.section_key,
    heading: row.heading,
    content: row.content,
    ordinal: row.ordinal,
    document: {
      title: row.title,
      sourcePath: row.source_path,
      version: row.version,
      documentDate: row.document_date,
      teamSlug: row.document_team_slug
    }
  };
}

export async function searchKnowledgeForTeam(readerTeamId, query, options = {}) {
  const hits = await searchKnowledge({
    readerTeamId,
    query,
    ...options
  });

  return hits.map((hit) => ({
    sectionId: hit.id,
    sectionKey: hit.section_key,
    heading: hit.heading,
    content: hit.content,
    score: hit.score,
    document: {
      id: hit.document_id,
      title: hit.document_title,
      sourcePath: hit.source_path,
      version: hit.version,
      documentDate: hit.document_date,
      teamSlug: hit.document_team_slug
    }
  }));
}
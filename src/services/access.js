import { pool } from "../db/pool.js";

export async function canReadDocumentTeam(readerTeamId, documentTeamId) {
  const result = await pool.query(
    `SELECT 1
     FROM team_document_access
     WHERE team_id = $1
       AND document_team_id = $2`,
    [readerTeamId, documentTeamId]
  );

  return result.rowCount > 0;
}

export async function listReadableDocuments(readerTeamId) {
  const result = await pool.query(
    `SELECT documents.id,
            documents.title,
            documents.source_path,
            documents.version,
            documents.document_date,
            owner.slug AS team_slug
     FROM documents
     JOIN teams AS owner ON owner.id = documents.team_id
     JOIN team_document_access AS access
       ON access.document_team_id = documents.team_id
      AND access.team_id = $1
     ORDER BY documents.title, documents.id`,
    [readerTeamId]
  );

  return result.rows;
}

import { pool } from "../db/pool.js";
import { buildAuditRecord } from "./auditRecord.js";

export { buildAuditRecord };

export async function recordAudit(input) {
  const record = buildAuditRecord(input);
  await pool.query(
    `INSERT INTO audit_logs (team_id, tool, query, outcome)
     VALUES ($1, $2, $3, $4)`,
    [record.teamId, record.tool, record.query, record.outcome]
  );
}

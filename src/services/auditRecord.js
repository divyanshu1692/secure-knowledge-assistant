export const AUDIT_OUTCOMES = ["ok", "not_found", "unauthorized", "refused", "error"];

const FORBIDDEN_FIELDS = new Set([
  "apiKey",
  "api_key",
  "authorization",
  "content",
  "embedding",
  "key",
  "keyHash",
  "key_hash",
  "password",
  "token"
]);

const TEAM_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function buildAuditRecord(input) {
  if (!input || typeof input !== "object") {
    throw new Error("Audit record is required");
  }

  for (const field of Object.keys(input)) {
    if (FORBIDDEN_FIELDS.has(field)) {
      throw new Error("Audit record cannot include secrets or document content");
    }
  }

  const tool = typeof input.tool === "string" ? input.tool.trim() : "";
  if (!tool || tool.length > 100) {
    throw new Error("Audit tool is required");
  }

  if (!AUDIT_OUTCOMES.includes(input.outcome)) {
    throw new Error("Audit outcome is invalid");
  }

  const teamId = input.teamId ?? null;
  if (teamId !== null && (typeof teamId !== "string" || !TEAM_ID_PATTERN.test(teamId))) {
    throw new Error("Audit team id is invalid");
  }

  const rawQuery = input.query == null ? "" : String(input.query);
  const query = rawQuery.replaceAll("\u0000", "").slice(0, 2000);

  return {
    teamId,
    tool,
    query,
    outcome: input.outcome
  };
}

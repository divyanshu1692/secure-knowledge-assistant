import { pool } from "../db/pool.js";
import { hashApiKey } from "./apiKeyHash.js";

const MAX_API_KEY_LENGTH = 256;

export { hashApiKey };

export async function findTeamByApiKey(apiKey) {
  if (typeof apiKey !== "string") {
    return null;
  }

  const trimmed = apiKey.trim();
  if (!trimmed || trimmed.length > MAX_API_KEY_LENGTH) {
    return null;
  }

  const keyHash = hashApiKey(trimmed);
  const result = await pool.query(
    `SELECT teams.id, teams.slug, teams.name
     FROM api_keys
     JOIN teams ON teams.id = api_keys.team_id
     WHERE api_keys.key_hash = $1
       AND api_keys.revoked_at IS NULL`,
    [keyHash]
  );

  return result.rows[0] ?? null;
}

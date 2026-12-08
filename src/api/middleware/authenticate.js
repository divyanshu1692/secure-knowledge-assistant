import { findTeamByApiKey } from "../../services/apiKeys.js";
import { recordAudit } from "../../services/audit.js";

export function readApiKey(req) {
  const authorization = req.get("authorization") || "";
  if (authorization.toLowerCase().startsWith("bearer ")) {
    return authorization.slice(7).trim();
  }

  const headerKey = req.get("x-api-key");
  return headerKey ? headerKey.trim() : "";
}

export function createAuthenticate({ findTeam = findTeamByApiKey, audit = recordAudit } = {}) {
  return async function authenticate(req, res, next) {
    try {
      const apiKey = readApiKey(req);
      const team = apiKey ? await findTeam(apiKey) : null;

      if (!team) {
        await audit({
          teamId: null,
          tool: "authenticate",
          query: "",
          outcome: "unauthorized"
        });
        res.status(401).json({ error: "unauthorized" });
        return;
      }

      req.team = {
        id: team.id,
        slug: team.slug,
        name: team.name
      };
      next();
    } catch (error) {
      next(error);
    }
  };
}

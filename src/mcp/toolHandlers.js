import {
  getDocumentSection,
  listSources,
  searchKnowledgeForTeam
} from "../services/knowledge.js";
import { recordAudit } from "../services/audit.js";
import { GENERIC_NOT_FOUND_MESSAGE } from "./constants.js";

export async function handleListSources(team, { audit = recordAudit } = {}) {
  try {
    const sources = await listSources(team.id);
    await audit({
      teamId: team.id,
      tool: "list_sources",
      query: "",
      outcome: "ok"
    });
    return { sources };
  } catch (error) {
    await audit({
      teamId: team.id,
      tool: "list_sources",
      query: "",
      outcome: "error"
    });
    throw error;
  }
}

export async function handleGetDocumentSection(
  team,
  { sourcePath, sectionKey },
  { audit = recordAudit } = {}
) {
  const query = `${sourcePath}#${sectionKey}`;
  try {
    const section = await getDocumentSection(team.id, { sourcePath, sectionKey });
    if (!section) {
      await audit({
        teamId: team.id,
        tool: "get_document_section",
        query,
        outcome: "not_found"
      });
      return {
        status: "not_found",
        message: GENERIC_NOT_FOUND_MESSAGE
      };
    }

    await audit({
      teamId: team.id,
      tool: "get_document_section",
      query,
      outcome: "ok"
    });
    return { section };
  } catch (error) {
    await audit({
      teamId: team.id,
      tool: "get_document_section",
      query,
      outcome: "error"
    });
    throw error;
  }
}

export async function handleSearchKnowledge(
  team,
  query,
  { audit = recordAudit, search = searchKnowledgeForTeam } = {}
) {
  const trimmed = query.trim();
  try {
    const results = await search(team.id, trimmed);
    if (results.length === 0) {
      await audit({
        teamId: team.id,
        tool: "search_knowledge",
        query: trimmed,
        outcome: "not_found"
      });
      return {
        status: "not_found",
        message: GENERIC_NOT_FOUND_MESSAGE,
        results: []
      };
    }

    await audit({
      teamId: team.id,
      tool: "search_knowledge",
      query: trimmed,
      outcome: "ok"
    });
    return { results };
  } catch (error) {
    await audit({
      teamId: team.id,
      tool: "search_knowledge",
      query: trimmed,
      outcome: "error"
    });
    throw error;
  }
}
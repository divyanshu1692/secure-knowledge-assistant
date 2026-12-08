import { createAskGraph } from "./graph.js";
import { recordAudit } from "../services/audit.js";

export async function runAsk(team, question, options = {}) {
  const trimmed = question.trim();
  if (!trimmed) {
    throw new Error("Question is required");
  }

  const graph = createAskGraph(team.id, options);
  const result = await graph.invoke({
    question: trimmed,
    searchQuery: trimmed,
    rewriteCount: 0
  });

  await recordAudit({
    teamId: team.id,
    tool: "ask",
    query: trimmed,
    outcome: result.refused ? "refused" : "ok"
  });

  return {
    answer: result.answer,
    citations: result.citations,
    refused: result.refused
  };
}
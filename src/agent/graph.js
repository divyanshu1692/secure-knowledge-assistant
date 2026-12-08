import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import { ChatGroq } from "@langchain/groq";
import { env } from "../config/env.js";
import { searchKnowledgeForTeam } from "../services/knowledge.js";
import { GENERIC_NOT_FOUND_MESSAGE } from "../mcp/constants.js";

const RELEVANCE_MIN_SCORE = 0.12;
const MAX_CONTEXT_HITS = 5;

export const AskState = Annotation.Root({
  question: Annotation(),
  searchQuery: Annotation(),
  hits: Annotation({
    reducer: (_, update) => update ?? [],
    default: () => []
  }),
  rewriteCount: Annotation({
    reducer: (_, update) => update ?? 0,
    default: () => 0
  }),
  answer: Annotation({
    reducer: (_, update) => update ?? "",
    default: () => ""
  }),
  citations: Annotation({
    reducer: (_, update) => update ?? [],
    default: () => []
  }),
  refused: Annotation({
    reducer: (_, update) => update ?? false,
    default: () => false
  })
});

function messageText(content) {
  if (typeof content === "string") {
    return content;
  }
  if (!Array.isArray(content)) {
    return String(content ?? "");
  }
  return content
    .map((part) => (typeof part === "string" ? part : part?.text ?? ""))
    .join("");
}

function buildCitations(hits) {
  return hits.slice(0, MAX_CONTEXT_HITS).map((hit) => ({
    documentTitle: hit.document.title,
    sourcePath: hit.document.sourcePath,
    sectionKey: hit.sectionKey,
    heading: hit.heading,
    version: hit.document.version,
    documentDate: hit.document.documentDate
  }));
}

export function createAskGraph(readerTeamId, { llm, search = searchKnowledgeForTeam } = {}) {
  const model =
    llm ??
    new ChatGroq({
      apiKey: env.GROQ_API_KEY,
      model: env.GROQ_MODEL,
      temperature: 0
    });

  async function retrieve(state) {
    const query = state.searchQuery ?? state.question;
    const hits = await search(readerTeamId, query);
    return { hits };
  }

  function routeAfterRetrieve(state) {
    const top = state.hits[0];
    if (top && top.score >= RELEVANCE_MIN_SCORE) {
      return "compose";
    }
    if (state.rewriteCount < 1) {
      return "rewrite";
    }
    return "refuseAnswer";
  }

  async function rewrite(state) {
    const response = await model.invoke([
      {
        role: "system",
        content:
          "Rewrite the employee question into a short keyword search query for internal company policy documents. Reply with only the query text."
      },
      { role: "user", content: state.question }
    ]);
    return {
      searchQuery: messageText(response.content).trim(),
      rewriteCount: state.rewriteCount + 1
    };
  }

  async function composeAnswer(state) {
    const hits = state.hits.slice(0, MAX_CONTEXT_HITS);
    const context = hits
      .map(
        (hit, index) =>
          `[${index + 1}] ${hit.document.title} (${hit.document.sourcePath}#${hit.sectionKey})\n${hit.heading ?? ""}\n${hit.content}`
      )
      .join("\n\n");

    const response = await model.invoke([
      {
        role: "system",
        content:
          "You answer using only the provided excerpts. Include inline references like [1] matching excerpt numbers. If excerpts are insufficient, reply exactly: I don't know."
      },
      {
        role: "user",
        content: `Question: ${state.question}\n\nExcerpts:\n${context}`
      }
    ]);

    return {
      answer: messageText(response.content).trim(),
      citations: buildCitations(hits),
      refused: false
    };
  }

  function refuseAnswer() {
    return {
      refused: true,
      answer: `I don't know. ${GENERIC_NOT_FOUND_MESSAGE}`,
      citations: []
    };
  }

  const graph = new StateGraph(AskState)
    .addNode("retrieve", retrieve)
    .addNode("rewrite", rewrite)
    .addNode("compose", composeAnswer)
    .addNode("refuseAnswer", refuseAnswer)
    .addEdge(START, "retrieve")
    .addConditionalEdges("retrieve", routeAfterRetrieve, {
      compose: "compose",
      rewrite: "rewrite",
      refuseAnswer: "refuseAnswer"
    })
    .addEdge("rewrite", "retrieve")
    .addEdge("compose", END)
    .addEdge("refuseAnswer", END);

  return graph.compile();
}
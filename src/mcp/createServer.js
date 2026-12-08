import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  handleGetDocumentSection,
  handleListSources,
  handleSearchKnowledge
} from "./toolHandlers.js";

function toolText(payload) {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(payload, null, 2)
      }
    ]
  };
}

export function createKnowledgeMcpServer(team) {
  const server = new McpServer({
    name: "secure-knowledge-assistant",
    version: "1.0.0"
  });

  server.registerTool(
    "list_sources",
    {
      description:
        "List policy and handbook documents visible to the authenticated team. Team is determined by the server API key, not by tool arguments.",
      inputSchema: {}
    },
    async () => toolText(await handleListSources(team))
  );

  server.registerTool(
    "get_document_section",
    {
      description:
        "Fetch a single document section by source path and section key. Returns a generic not-found response when the section is missing or not permitted.",
      inputSchema: {
        sourcePath: z
          .string()
          .min(1)
          .describe("Document path, e.g. documents/hr/hr_leave_policy_v2.md"),
        sectionKey: z.string().min(1).describe("Section slug, e.g. annual-leave")
      }
    },
    async ({ sourcePath, sectionKey }) =>
      toolText(await handleGetDocumentSection(team, { sourcePath, sectionKey }))
  );

  server.registerTool(
    "search_knowledge",
    {
      description:
        "Semantic search over team-accessible knowledge sections. Do not pass team or role in the query; access is enforced server-side.",
      inputSchema: {
        query: z.string().min(1).describe("Employee question or search phrase")
      }
    },
    async ({ query }) => toolText(await handleSearchKnowledge(team, query))
  );

  return server;
}
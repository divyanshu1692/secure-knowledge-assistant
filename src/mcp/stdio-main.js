import "dotenv/config";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { findTeamByApiKey } from "../services/apiKeys.js";
import { createKnowledgeMcpServer } from "./createServer.js";

async function main() {
  const apiKey = process.env.SKA_MCP_API_KEY?.trim();
  if (!apiKey) {
    console.error("SKA_MCP_API_KEY is required for the MCP stdio server.");
    process.exit(1);
  }

  const team = await findTeamByApiKey(apiKey);
  if (!team) {
    console.error("SKA_MCP_API_KEY is invalid or revoked.");
    process.exit(1);
  }

  const server = createKnowledgeMcpServer({
    id: team.id,
    slug: team.slug,
    name: team.name
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
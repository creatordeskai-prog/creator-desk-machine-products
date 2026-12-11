#!/usr/bin/env node
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  ListToolsRequestSchema,
  CallToolRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

const endpoint = new URL("https://api.creatordeskai.com/mcp");
const key = process.env.CREATOR_DESK_API_KEY?.trim();
const upstream = new Client({
  name: "@creatordeskai/mcp-server",
  version: "0.1.0",
});
const transport = new StreamableHTTPClientTransport(endpoint, {
  requestInit: {
    redirect: "error",
    headers: key ? { Authorization: "Bearer " + key } : {},
  },
});
const server = new Server(
  { name: "Creator Desk AI", version: "0.1.0" },
  {
    capabilities: { tools: {} },
    instructions:
      "Tools are hosted by Creator Desk AI. This bridge does not sign or pay x402 challenges. Supplying a Creator Desk API key can enable metered calls where accepted.",
  },
);

function diagnostic(text: string) {
  process.stderr.write("[Creator Desk MCP] " + text + "\n");
}

server.setRequestHandler(
  ListToolsRequestSchema,
  (req, { signal }) => upstream.listTools(req.params, { signal, timeout: 30_000 }),
);
server.setRequestHandler(
  CallToolRequestSchema,
  (req, { signal }) => upstream.callTool(req.params, undefined, { signal, timeout: 60_000 }),
);

let closing = false;
async function close() {
  if (closing) return;
  closing = true;
  await Promise.allSettled([server.close(), upstream.close()]);
}
process.once("SIGINT", () => void close());
process.once("SIGTERM", () => void close());
server.onerror = () => diagnostic("Local MCP protocol error.");
server.onclose = () => void close();
upstream.onerror = () => diagnostic("Upstream MCP transport error.");

try {
  await upstream.connect(transport, { timeout: 15_000 });
  await server.connect(new StdioServerTransport());
} catch {
  diagnostic("Could not connect to the Creator Desk MCP endpoint.");
  process.exitCode = 1;
  await close();
}

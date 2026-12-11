# Creator Desk AI MCP server

A lightweight stdio bridge for the hosted Creator Desk AI MCP tools. Runs on Node.js 22.12 or newer. It lists the live MCP catalog; it does not expose every standalone HTTP route or change any server routes.

## Claude Desktop, Cursor, or Windsurf

Open the relevant MCP configuration:

- **Claude Desktop:** Settings → Developer → Edit Config (`claude_desktop_config.json`).
- **Cursor:** use `.cursor/mcp.json` in your project, or `~/.cursor/mcp.json` for all projects.
- **Windsurf:** open Cascade's MCP settings and choose **View raw config** (`mcp_config.json`).

After npm publication (not yet published), merge this entry into your existing `mcpServers` object:

```json
{
  "mcpServers": {
    "creator-desk": {
      "command": "npx",
      "args": ["-y", "@creatordeskai/mcp-server@0.1.0"]
    }
  }
}
```

For a pre-publication test, use the same configuration with `"args": ["-y", "--package=/absolute/path/creatordeskai-mcp-server-0.1.0.tgz", "mcp-server"]`. If your Windows client cannot launch `npx` directly, set the command to `cmd` and prefix the args with `/c`, `npx`.

Listing tools does not require an API key. To enable metered usage on eligible tools, supply `CREATOR_DESK_API_KEY` through your MCP client's private environment configuration. Calls using this key may incur charges; do not give it to an agent that cannot spend. The key is sent only to the fixed Creator Desk HTTPS MCP endpoint, with redirects disabled. Never commit the key or put it in command arguments. This bridge contains no wallet support and cannot automatically sign or pay x402 challenges. Use the documented x402 client directly for those calls.

## Build and test a local tarball

From `packages/mcp-server`:

```sh
npm ci --ignore-scripts --cache .npm-cache
npm run typecheck
npm pack
python3 smoke.py
```

The smoke test launches the tarball with npx and checks the live tool catalog without invoking or paying for any tool. It requires Python 3 and uses npm's local cache (populated by `npm ci`).

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import type { AppServices } from './services.js';
import { registerPrompts } from '../mcp/prompts/registerPrompts.js';
import { registerResources } from '../mcp/resources/registerResources.js';
import { registerTools } from '../mcp/tools/registerTools.js';

export function createOpenProjectMcpServer(services: AppServices): McpServer {
  const server = new McpServer(
    {
      name: 'openproject-mcp-server',
      version: '0.1.0',
    },
    {
      capabilities: {
        logging: {},
      },
    },
  );

  registerTools(server, services);
  registerResources(server, services);
  registerPrompts(server);

  return server;
}

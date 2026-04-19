import { once } from 'node:events';

import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

import { loadConfig } from './config/env.js';
import { createOpenProjectMcpServer } from './server/mcp-server.js';
import { startHttpServer } from './server/http.js';
import { createServices } from './server/services.js';

async function main(): Promise<void> {
  const config = loadConfig();
  const services = await createServices(config);

  if (config.transport === 'http') {
    const httpServer = await startHttpServer(services);
    const shutdown = async () => {
      await new Promise<void>((resolve, reject) => httpServer.close((error) => (error ? reject(error) : resolve())));
      process.exit(0);
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
    await once(process, 'beforeExit');
    return;
  }

  const server = createOpenProjectMcpServer(services);
  const transport = new StdioServerTransport();
  await server.connect(transport);

  const shutdown = async () => {
    await server.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});

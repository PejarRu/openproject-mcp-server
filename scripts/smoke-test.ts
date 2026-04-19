import { PassThrough } from 'node:stream';

import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

import { loadConfig } from '../src/config/env.js';
import { createOpenProjectMcpServer } from '../src/server/mcp-server.js';
import { createServices } from '../src/server/services.js';

async function main(): Promise<void> {
  const config = loadConfig({
    ...process.env,
    OPENPROJECT_BASE_URL: process.env.OPENPROJECT_BASE_URL ?? 'https://openproject.example.com',
    OPENPROJECT_OPENAPI_FILE:
      process.env.OPENPROJECT_OPENAPI_FILE ?? new URL('../test/fixtures/minimal-spec.json', import.meta.url).pathname,
  });
  const services = await createServices(config);
  const server = createOpenProjectMcpServer(services);
  const transport = new StdioServerTransport(new PassThrough(), new PassThrough());
  await server.connect(transport);
  await server.close();
  console.log(
    JSON.stringify(
      {
        status: 'ok',
        operations: services.catalog.listOperations().length,
        schemas: services.catalog.listSchemas().length,
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});

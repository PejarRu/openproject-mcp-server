import type { Server as HttpServer } from 'node:http';

import { createMcpExpressApp } from '@modelcontextprotocol/sdk/server/express.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { Request, Response } from 'express';

import { createOpenProjectMcpServer } from './mcp-server.js';
import type { AppServices } from './services.js';

function jsonRpcMethodNotAllowed() {
  return {
    jsonrpc: '2.0',
    error: {
      code: -32000,
      message: 'Method not allowed.',
    },
    id: null,
  };
}

export async function startHttpServer(services: AppServices): Promise<HttpServer> {
  const app = createMcpExpressApp({
    host: services.config.host,
  });

  app.post('/mcp', async (req: Request, res: Response) => {
    const server = createOpenProjectMcpServer(services);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });

    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (error) {
      services.logger.error('HTTP transport error', {
        error: error instanceof Error ? error.message : String(error),
      });
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          error: {
            code: -32603,
            message: 'Internal server error',
          },
          id: null,
        });
      }
    } finally {
      res.on('close', async () => {
        await transport.close();
        await server.close();
      });
    }
  });

  app.get('/mcp', (_req: Request, res: Response) => {
    res.status(405).json(jsonRpcMethodNotAllowed());
  });
  app.delete('/mcp', (_req: Request, res: Response) => {
    res.status(405).json(jsonRpcMethodNotAllowed());
  });

  return await new Promise<HttpServer>((resolve, reject) => {
    const httpServer = app.listen(services.config.port, services.config.host, (error?: Error) => {
      if (error) {
        reject(error);
        return;
      }
      services.logger.info(`HTTP MCP transport listening on http://${services.config.host}:${services.config.port}/mcp`);
      resolve(httpServer);
    });
  });
}

import { ResourceTemplate, type McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import type { AppServices } from '../../server/services.js';
import { invokeCatalogOperation } from '../../openproject/invoke.js';

function jsonResource(uri: string, payload: unknown) {
  return {
    contents: [
      {
        uri,
        mimeType: 'application/json',
        text: JSON.stringify(payload, null, 2),
      },
    ],
  };
}

function templateValue(value: string | string[]): string {
  return Array.isArray(value) ? value[0] ?? '' : value;
}

export function registerResources(server: McpServer, services: AppServices): void {
  server.registerResource(
    'openproject-catalog',
    'openproject://catalog',
    {
      title: 'OpenProject API Catalog',
      description: 'Indexed operation and schema catalog derived from the loaded OpenAPI spec.',
      mimeType: 'application/json',
    },
    async (uri) => jsonResource(uri.href, services.catalog.getCatalog()),
  );

  server.registerResource(
    'openproject-projects',
    'openproject://projects',
    {
      title: 'OpenProject Projects',
      description: 'Live list of OpenProject projects.',
      mimeType: 'application/json',
    },
    async (uri) => {
      const result = await invokeCatalogOperation(services, {
        path: '/api/v3/projects',
        method: 'GET',
      });
      return jsonResource(uri.href, result);
    },
  );

  server.registerResource(
    'openproject-queries',
    'openproject://queries',
    {
      title: 'OpenProject Queries',
      description: 'Live list of saved queries.',
      mimeType: 'application/json',
    },
    async (uri) => {
      const result = await invokeCatalogOperation(services, {
        path: '/api/v3/queries',
        method: 'GET',
      });
      return jsonResource(uri.href, result);
    },
  );

  server.registerResource(
    'openproject-operation',
    new ResourceTemplate('openproject://operations/{operationId}', { list: undefined }),
    {
      title: 'OpenProject Operation',
      description: 'OpenAPI metadata for a single indexed operation.',
      mimeType: 'application/json',
    },
    async (uri, { operationId }) => {
      const operation = services.catalog.resolveOperation({ operationId: templateValue(operationId) });
      if (!operation) {
        throw new Error(`Operation "${templateValue(operationId)}" not found.`);
      }
      return jsonResource(uri.href, operation);
    },
  );

  server.registerResource(
    'openproject-schema',
    new ResourceTemplate('openproject://schemas/{schemaName}', { list: undefined }),
    {
      title: 'OpenProject Schema',
      description: 'OpenAPI component schema by name.',
      mimeType: 'application/json',
    },
    async (uri, { schemaName }) => {
      const schema = services.catalog.getSchema(templateValue(schemaName));
      if (!schema) {
        throw new Error(`Schema "${templateValue(schemaName)}" not found.`);
      }
      return jsonResource(uri.href, schema);
    },
  );

  server.registerResource(
    'openproject-project',
    new ResourceTemplate('openproject://projects/{id}', { list: undefined }),
    {
      title: 'OpenProject Project',
      description: 'Live project details.',
      mimeType: 'application/json',
    },
    async (uri, { id }) => {
      const result = await invokeCatalogOperation(services, {
        path: '/api/v3/projects/{id}',
        method: 'GET',
        pathParams: { id: templateValue(id) },
      });
      return jsonResource(uri.href, result);
    },
  );

  server.registerResource(
    'openproject-work-package',
    new ResourceTemplate('openproject://work-packages/{id}', { list: undefined }),
    {
      title: 'OpenProject Work Package',
      description: 'Live work package details.',
      mimeType: 'application/json',
    },
    async (uri, { id }) => {
      const result = await invokeCatalogOperation(services, {
        path: '/api/v3/work_packages/{id}',
        method: 'GET',
        pathParams: { id: templateValue(id) },
      });
      return jsonResource(uri.href, result);
    },
  );

  server.registerResource(
    'openproject-user',
    new ResourceTemplate('openproject://users/{id}', { list: undefined }),
    {
      title: 'OpenProject User',
      description: 'Live user details.',
      mimeType: 'application/json',
    },
    async (uri, { id }) => {
      const result = await invokeCatalogOperation(services, {
        path: '/api/v3/users/{id}',
        method: 'GET',
        pathParams: { id: templateValue(id) },
      });
      return jsonResource(uri.href, result);
    },
  );
}

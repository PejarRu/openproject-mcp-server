import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AppConfig } from '../../src/config/env.js';
import { createServices } from '../../src/server/services.js';
import { invokeCatalogOperation } from '../../src/openproject/invoke.js';
import { normalizeOpenProjectBaseUrl } from '../../src/openproject/url.js';

const fixturePath = new URL('../fixtures/minimal-spec.json', import.meta.url).pathname;

const baseConfig: AppConfig = {
  baseUrl: 'https://openproject.example.com',
  normalizedBaseUrl: normalizeOpenProjectBaseUrl('https://openproject.example.com'),
  apiToken: 'secret-token',
  authMode: 'bearer',
  basicUsername: 'apikey',
  writeEnabled: false,
  openapiFile: fixturePath,
  openapiUrl: undefined,
  specCacheDir: '.openapi-cache',
  httpTimeoutMs: 15_000,
  maxRetries: 0,
  transport: 'stdio',
  host: '127.0.0.1',
  port: 3000,
  logLevel: 'error',
  userAgent: 'test-agent',
};

describe('integrated invocation flow', () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lists projects through the client and catalog', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          _embedded: {
            elements: [{ id: 1, name: 'Demo Project' }],
          },
        }),
        {
          status: 200,
          headers: {
            'content-type': 'application/hal+json',
          },
        },
      ),
    );

    const services = await createServices(baseConfig);
    const result = await invokeCatalogOperation(services, {
      operationId: 'list_projects',
    });

    expect((result.data as Record<string, unknown>)._embedded).toBeTruthy();
    expect(vi.mocked(globalThis.fetch).mock.calls[0]?.[0].toString()).toContain('/api/v3/projects');
  });

  it('lists work packages through generic invocation', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          _embedded: {
            elements: [{ id: 42, subject: 'Implement MCP server' }],
          },
        }),
        {
          status: 200,
          headers: {
            'content-type': 'application/hal+json',
          },
        },
      ),
    );

    const services = await createServices(baseConfig);
    const result = await invokeCatalogOperation(services, {
      path: '/api/v3/work_packages',
      method: 'GET',
    });

    expect((result.data as Record<string, unknown>)._embedded).toBeTruthy();
    expect(vi.mocked(globalThis.fetch).mock.calls[0]?.[0].toString()).toContain('/api/v3/work_packages');
  });

  it('resolves path parameters for generic operation execution', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ id: 7, name: 'Project Seven' }), {
        status: 200,
        headers: {
          'content-type': 'application/json',
        },
      }),
    );

    const services = await createServices(baseConfig);
    const result = await invokeCatalogOperation(services, {
      operationId: 'View_project',
      pathParams: { id: 7 },
    });

    expect((result.data as Record<string, unknown>).id).toBe(7);
    expect(vi.mocked(globalThis.fetch).mock.calls[0]?.[0].toString()).toContain('/api/v3/projects/7');
  });
});

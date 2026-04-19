import { describe, expect, it } from 'vitest';

import { createLogger } from '../../src/logging/logger.js';
import { loadOpenApiSpec } from '../../src/openapi/spec-loader.js';
import type { AppConfig } from '../../src/config/env.js';
import { normalizeOpenProjectBaseUrl } from '../../src/openproject/url.js';

const baseConfig: AppConfig = {
  baseUrl: 'https://openproject.example.com',
  normalizedBaseUrl: normalizeOpenProjectBaseUrl('https://openproject.example.com'),
  apiToken: undefined,
  authMode: 'bearer',
  basicUsername: 'apikey',
  writeEnabled: false,
  openapiFile: undefined,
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

describe('loadOpenApiSpec', () => {
  it('loads JSON specs from file', async () => {
    const spec = await loadOpenApiSpec(
      {
        ...baseConfig,
        openapiFile: new URL('../fixtures/minimal-spec.json', import.meta.url).pathname,
      },
      createLogger('error', []),
    );
    expect(spec.rawDocument.info?.title).toBe('Minimal OpenProject API v3');
  });

  it('loads YAML specs from file', async () => {
    const spec = await loadOpenApiSpec(
      {
        ...baseConfig,
        openapiFile: new URL('../fixtures/minimal-spec.yml', import.meta.url).pathname,
      },
      createLogger('error', []),
    );
    expect(spec.rawDocument.paths?.['/api/v3/projects']?.get?.operationId).toBe('list_projects');
  });
});

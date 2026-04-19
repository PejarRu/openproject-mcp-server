import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { OpenApiCatalog } from '../../src/openapi/catalog.js';
import type { OpenApiDocument } from '../../src/openapi/types.js';

function loadFixture(name: string): OpenApiDocument {
  return JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8')) as OpenApiDocument;
}

describe('OpenApiCatalog', () => {
  it('indexes operations and schemas', () => {
    const spec = loadFixture('minimal-spec.json');
    const catalog = new OpenApiCatalog(spec, spec);
    expect(catalog.listOperations().some((operation) => operation.operationId === 'list_projects')).toBe(true);
    expect(catalog.getSchema('ProjectCreate')?.name).toBe('ProjectCreate');
  });

  it('resolves operations by signature', () => {
    const spec = loadFixture('minimal-spec.json');
    const catalog = new OpenApiCatalog(spec, spec);
    expect(catalog.resolveOperation({ path: '/api/v3/projects/{id}', method: 'GET' })?.operationId).toBe('View_project');
  });

  it('validates required body schema for writes', () => {
    const spec = loadFixture('minimal-spec.json');
    const catalog = new OpenApiCatalog(spec, spec);
    const operation = catalog.resolveOperation({ operationId: 'create_project' });
    expect(operation).toBeTruthy();
    const issues = catalog.validateInvocationInput(operation!, {
      body: {},
    });
    expect(issues.some((issue) => issue.location === 'body')).toBe(true);
  });
});

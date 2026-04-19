import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';

import SwaggerParser from '@apidevtools/swagger-parser';
import YAML from 'yaml';

import type { AppConfig } from '../config/env.js';
import type { Logger } from '../logging/logger.js';
import type { LoadedOpenApiSpec, OpenApiDocument } from './types.js';
import type { OpenApiCatalog } from './catalog.js';
import { buildOpenProjectAuthHeaders } from '../openproject/auth.js';

function parseSpecPayload(payload: string, sourceLocation: string): OpenApiDocument {
  if (sourceLocation.endsWith('.yaml') || sourceLocation.endsWith('.yml')) {
    return YAML.parse(payload) as OpenApiDocument;
  }

  try {
    return JSON.parse(payload) as OpenApiDocument;
  } catch {
    return YAML.parse(payload) as OpenApiDocument;
  }
}

async function loadFromFile(path: string): Promise<{ document: OpenApiDocument; sourceLocation: string }> {
  const payload = await readFile(path, 'utf8');
  return {
    document: parseSpecPayload(payload, path),
    sourceLocation: path,
  };
}

async function fetchDocument(
  url: string,
  config: AppConfig,
): Promise<{ document: OpenApiDocument; sourceLocation: string }> {
  const response = await fetch(url, {
    headers: {
      Accept: 'application/json, application/yaml, text/yaml',
      'User-Agent': config.userAgent,
      ...buildOpenProjectAuthHeaders({
        authMode: config.authMode,
        apiToken: config.apiToken,
        basicUsername: config.basicUsername,
      }),
    },
    signal: AbortSignal.timeout(config.httpTimeoutMs),
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch OpenAPI spec from ${url}: ${response.status}`);
  }

  const payload = await response.text();
  return {
    document: parseSpecPayload(payload, url),
    sourceLocation: url,
  };
}

export async function loadOpenApiSpec(config: AppConfig, logger: Logger): Promise<LoadedOpenApiSpec> {
  let sourceType: LoadedOpenApiSpec['sourceType'];
  let loaded: { document: OpenApiDocument; sourceLocation: string };

  if (config.openapiFile) {
    sourceType = 'file';
    loaded = await loadFromFile(config.openapiFile);
  } else if (config.openapiUrl) {
    sourceType = 'url';
    loaded = await fetchDocument(config.openapiUrl, config);
  } else if (config.normalizedBaseUrl) {
    sourceType = 'discovery';
    try {
      loaded = await fetchDocument(config.normalizedBaseUrl.specJsonUrl, config);
    } catch (jsonError) {
      logger.warn('Falling back from spec.json to spec.yml discovery', {
        error: jsonError instanceof Error ? jsonError.message : String(jsonError),
      });
      loaded = await fetchDocument(config.normalizedBaseUrl.specYamlUrl, config);
    }
  } else {
    throw new Error('No OpenAPI source configured.');
  }

  const parser = new SwaggerParser();
  const dereferenced = (await parser.dereference(loaded.document as unknown as never)) as unknown as OpenApiDocument;

  return {
    sourceType,
    sourceLocation: loaded.sourceLocation,
    rawDocument: loaded.document,
    dereferencedDocument: dereferenced,
    loadedAt: new Date().toISOString(),
  };
}

export async function writeOpenApiCache(
  config: AppConfig,
  spec: LoadedOpenApiSpec,
  catalog: OpenApiCatalog,
): Promise<void> {
  await mkdir(config.specCacheDir, { recursive: true });
  await writeFile(join(config.specCacheDir, 'spec.raw.json'), JSON.stringify(spec.rawDocument, null, 2));
  await writeFile(join(config.specCacheDir, 'spec.dereferenced.json'), JSON.stringify(spec.dereferencedDocument, null, 2));
  await writeFile(
    join(config.specCacheDir, 'catalog.json'),
    JSON.stringify(
      {
        info: catalog.info,
        operations: catalog.listOperations(),
        schemas: catalog.listSchemas().map((schema) => schema.name),
        sourceType: spec.sourceType,
        sourceLocation: spec.sourceLocation,
        loadedAt: spec.loadedAt,
      },
      null,
      2,
    ),
  );
  await writeFile(join(config.specCacheDir, 'source.txt'), `${basename(spec.sourceLocation)}\n`);
}

import type { AppConfig } from '../config/env.js';
import { loadConfig } from '../config/env.js';
import { createLogger, type Logger } from '../logging/logger.js';
import { OpenApiCatalog } from '../openapi/catalog.js';
import { loadOpenApiSpec, writeOpenApiCache } from '../openapi/spec-loader.js';
import type { LoadedOpenApiSpec } from '../openapi/types.js';
import { OpenProjectClient } from '../openproject/client.js';

export interface AppServices {
  config: AppConfig;
  logger: Logger;
  spec: LoadedOpenApiSpec;
  catalog: OpenApiCatalog;
  client: OpenProjectClient;
}

export async function createServices(config = loadConfig()): Promise<AppServices> {
  const logger = createLogger(config.logLevel, [config.apiToken ?? '']);
  const spec = await loadOpenApiSpec(config, logger);
  const catalog = new OpenApiCatalog(spec.rawDocument, spec.dereferencedDocument);
  await writeOpenApiCache(config, spec, catalog);
  const client = new OpenProjectClient(config, logger);

  return {
    config,
    logger,
    spec,
    catalog,
    client,
  };
}

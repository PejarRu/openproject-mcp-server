import { loadConfig } from '../src/config/env.js';
import { createServices } from '../src/server/services.js';

async function main(): Promise<void> {
  const config = loadConfig();
  const services = await createServices(config);
  console.log(
    JSON.stringify(
      {
        sourceType: services.spec.sourceType,
        sourceLocation: services.spec.sourceLocation,
        operationCount: services.catalog.listOperations().length,
        schemaCount: services.catalog.listSchemas().length,
        cacheDir: services.config.specCacheDir,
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

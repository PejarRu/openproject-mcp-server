import { describe, expect, it } from 'vitest';

import { loadConfig } from '../../src/config/env.js';
import { invokeCatalogOperation } from '../../src/openproject/invoke.js';
import { createServices } from '../../src/server/services.js';

const runReal = process.env.OPENPROJECT_RUN_REAL_TESTS === 'true';

describe.skipIf(!runReal)('real OpenProject integration', () => {
  it('lists projects against a live instance', async () => {
    const services = await createServices(loadConfig(process.env));
    const result = await invokeCatalogOperation(services, {
      path: '/api/v3/projects',
      method: 'GET',
    });

    expect(result.status).toBe(200);
  });
});

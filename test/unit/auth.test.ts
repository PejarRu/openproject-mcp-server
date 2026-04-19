import { describe, expect, it } from 'vitest';

import { buildOpenProjectAuthHeaders } from '../../src/openproject/auth.js';

describe('buildOpenProjectAuthHeaders', () => {
  it('builds bearer auth headers', () => {
    expect(
      buildOpenProjectAuthHeaders({
        authMode: 'bearer',
        apiToken: 'secret-token',
        basicUsername: 'apikey',
      }),
    ).toEqual({
      Authorization: 'Bearer secret-token',
    });
  });

  it('builds basic auth headers', () => {
    expect(
      buildOpenProjectAuthHeaders({
        authMode: 'basic',
        apiToken: 'secret-token',
        basicUsername: 'apikey',
      }).Authorization,
    ).toMatch(/^Basic /);
  });

  it('returns no auth header without token', () => {
    expect(
      buildOpenProjectAuthHeaders({
        authMode: 'bearer',
        basicUsername: 'apikey',
      }),
    ).toEqual({});
  });
});

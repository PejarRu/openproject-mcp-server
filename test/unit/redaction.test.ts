import { describe, expect, it } from 'vitest';

import { redactSecrets } from '../../src/logging/redaction.js';

describe('redactSecrets', () => {
  it('redacts explicit secrets', () => {
    expect(redactSecrets('token secret-token', ['secret-token'])).toBe('token [REDACTED]');
  });

  it('redacts bearer headers', () => {
    expect(redactSecrets('Authorization: Bearer abc123', [])).toBe('Authorization: Bearer [REDACTED]');
  });

  it('redacts OpenProject token patterns', () => {
    expect(redactSecrets('opapi-abcdef123456', [])).toBe('[REDACTED]');
  });
});

import { describe, expect, it } from 'vitest';

import { assertWriteAllowed, isWriteMethod } from '../../src/openproject/write-gating.js';

describe('write gating', () => {
  it('recognizes read methods', () => {
    expect(isWriteMethod('GET')).toBe(false);
    expect(isWriteMethod('HEAD')).toBe(false);
    expect(isWriteMethod('POST')).toBe(true);
  });

  it('allows reads when writes are disabled', () => {
    expect(() => assertWriteAllowed('GET', false, 'list_projects')).not.toThrow();
  });

  it('blocks writes when disabled', () => {
    expect(() => assertWriteAllowed('POST', false, 'create_project')).toThrow(
      /OPENPROJECT_WRITE_ENABLED=false/,
    );
  });
});

import { describe, expect, it } from 'vitest';

import { normalizeOpenProjectBaseUrl } from '../../src/openproject/url.js';

describe('normalizeOpenProjectBaseUrl', () => {
  it('normalizes instance roots', () => {
    expect(normalizeOpenProjectBaseUrl('https://openproject.example.com')).toEqual({
      instanceBaseUrl: 'https://openproject.example.com',
      apiBaseUrl: 'https://openproject.example.com/api/v3',
      docsUrl: 'https://openproject.example.com/api/docs',
      specJsonUrl: 'https://openproject.example.com/api/v3/spec.json',
      specYamlUrl: 'https://openproject.example.com/api/v3/spec.yml',
    });
  });

  it('normalizes /api/v3 inputs', () => {
    expect(normalizeOpenProjectBaseUrl('https://openproject.example.com/api/v3/').apiBaseUrl).toBe(
      'https://openproject.example.com/api/v3',
    );
  });

  it('normalizes /api/docs inputs', () => {
    expect(normalizeOpenProjectBaseUrl('https://openproject.example.com/subpath/api/docs').instanceBaseUrl).toBe(
      'https://openproject.example.com/subpath',
    );
  });
});

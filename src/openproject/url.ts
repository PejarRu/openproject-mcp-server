export interface NormalizedOpenProjectBaseUrl {
  instanceBaseUrl: string;
  apiBaseUrl: string;
  docsUrl: string;
  specJsonUrl: string;
  specYamlUrl: string;
}

function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/, '');
}

function joinUrl(base: string, path: string): string {
  return `${trimTrailingSlash(base)}${path.startsWith('/') ? path : `/${path}`}`;
}

export function normalizeOpenProjectBaseUrl(input: string): NormalizedOpenProjectBaseUrl {
  const parsed = new URL(input);
  parsed.username = '';
  parsed.password = '';

  let pathname = trimTrailingSlash(parsed.pathname);
  if (pathname.endsWith('/api/docs')) {
    pathname = pathname.slice(0, -'/api/docs'.length);
  }
  if (pathname.endsWith('/api/v3')) {
    pathname = pathname.slice(0, -'/api/v3'.length);
  }
  if (pathname === '/') {
    pathname = '';
  }

  const instanceBaseUrl = `${parsed.origin}${pathname}`;
  const apiBaseUrl = joinUrl(instanceBaseUrl, '/api/v3');

  return {
    instanceBaseUrl,
    apiBaseUrl,
    docsUrl: joinUrl(instanceBaseUrl, '/api/docs'),
    specJsonUrl: joinUrl(instanceBaseUrl, '/api/v3/spec.json'),
    specYamlUrl: joinUrl(instanceBaseUrl, '/api/v3/spec.yml'),
  };
}

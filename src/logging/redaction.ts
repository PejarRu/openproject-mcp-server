const OPAPI_PATTERN = /\bopapi-[A-Za-z0-9_-]+\b/g;
const BEARER_PATTERN = /(Authorization:\s*Bearer\s+)([A-Za-z0-9._~+/=-]+)/gi;
const BASIC_PATTERN = /(Authorization:\s*Basic\s+)([A-Za-z0-9+/=]+)/gi;

function unique(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

export function redactSecrets(input: string, secrets: string[]): string {
  let output = input;
  for (const secret of unique(secrets)) {
    output = output.split(secret).join('[REDACTED]');
  }

  output = output.replace(OPAPI_PATTERN, '[REDACTED]');
  output = output.replace(BEARER_PATTERN, '$1[REDACTED]');
  output = output.replace(BASIC_PATTERN, '$1[REDACTED]');
  return output;
}

export function sanitizeForLogs(value: unknown, secrets: string[]): string {
  if (typeof value === 'string') {
    return redactSecrets(value, secrets);
  }

  try {
    return redactSecrets(JSON.stringify(value), secrets);
  } catch {
    return redactSecrets(String(value), secrets);
  }
}

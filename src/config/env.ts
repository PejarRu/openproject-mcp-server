import { resolve } from 'node:path';
import { z } from 'zod/v4';

import { normalizeOpenProjectBaseUrl, type NormalizedOpenProjectBaseUrl } from '../openproject/url.js';
import type { LogLevel } from '../logging/logger.js';
import type { OpenProjectAuthMode } from '../openproject/auth.js';

export interface AppConfig {
  baseUrl?: string;
  normalizedBaseUrl?: NormalizedOpenProjectBaseUrl;
  apiToken?: string;
  authMode: OpenProjectAuthMode;
  basicUsername: string;
  writeEnabled: boolean;
  openapiFile?: string;
  openapiUrl?: string;
  specCacheDir: string;
  httpTimeoutMs: number;
  maxRetries: number;
  transport: 'stdio' | 'http';
  host: string;
  port: number;
  logLevel: LogLevel;
  userAgent: string;
}

const envSchema = z.object({
  OPENPROJECT_BASE_URL: z.string().trim().optional(),
  OPENPROJECT_API_TOKEN: z.string().trim().optional(),
  OPENPROJECT_AUTH_MODE: z.enum(['bearer', 'basic']).default('bearer'),
  OPENPROJECT_BASIC_USERNAME: z.string().trim().default('apikey'),
  OPENPROJECT_WRITE_ENABLED: z
    .union([z.literal('true'), z.literal('false')])
    .default('false'),
  OPENPROJECT_OPENAPI_FILE: z.string().trim().optional(),
  OPENPROJECT_OPENAPI_URL: z.string().trim().optional(),
  OPENPROJECT_SPEC_CACHE_DIR: z.string().trim().default('.openapi-cache'),
  OPENPROJECT_HTTP_TIMEOUT_MS: z.coerce.number().int().positive().default(15_000),
  OPENPROJECT_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),
  MCP_TRANSPORT: z.enum(['stdio', 'http']).default('stdio'),
  HOST: z.string().trim().default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
});

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.parse(env);
  const normalizedBaseUrl = parsed.OPENPROJECT_BASE_URL
    ? normalizeOpenProjectBaseUrl(parsed.OPENPROJECT_BASE_URL)
    : undefined;

  if (!normalizedBaseUrl && !parsed.OPENPROJECT_OPENAPI_FILE && !parsed.OPENPROJECT_OPENAPI_URL) {
    throw new Error(
      'Configuration requires OPENPROJECT_BASE_URL, OPENPROJECT_OPENAPI_FILE, or OPENPROJECT_OPENAPI_URL.',
    );
  }

  return {
    baseUrl: parsed.OPENPROJECT_BASE_URL,
    normalizedBaseUrl,
    apiToken: parsed.OPENPROJECT_API_TOKEN,
    authMode: parsed.OPENPROJECT_AUTH_MODE,
    basicUsername: parsed.OPENPROJECT_BASIC_USERNAME,
    writeEnabled: parsed.OPENPROJECT_WRITE_ENABLED === 'true',
    openapiFile: parsed.OPENPROJECT_OPENAPI_FILE ? resolve(parsed.OPENPROJECT_OPENAPI_FILE) : undefined,
    openapiUrl: parsed.OPENPROJECT_OPENAPI_URL,
    specCacheDir: resolve(parsed.OPENPROJECT_SPEC_CACHE_DIR),
    httpTimeoutMs: parsed.OPENPROJECT_HTTP_TIMEOUT_MS,
    maxRetries: parsed.OPENPROJECT_MAX_RETRIES,
    transport: parsed.MCP_TRANSPORT,
    host: parsed.HOST,
    port: parsed.PORT,
    logLevel: parsed.LOG_LEVEL,
    userAgent: 'openproject-mcp-server/0.1.0',
  };
}

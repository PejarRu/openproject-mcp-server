import { URL } from 'node:url';

import type { Logger } from '../logging/logger.js';
import type { AppConfig } from '../config/env.js';
import { buildOpenProjectAuthHeaders } from './auth.js';

export interface OpenProjectRequestOptions {
  method?: string;
  path?: string;
  href?: string;
  query?: Record<string, unknown>;
  headers?: Record<string, string>;
  body?: unknown;
}

export interface OpenProjectResponse<T = unknown> {
  status: number;
  headers: Record<string, string>;
  data: T;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableStatus(status: number): boolean {
  return [408, 429, 500, 502, 503, 504].includes(status);
}

function isJsonLikeContentType(contentType: string | null): boolean {
  return !!contentType && /(application\/json|application\/hal\+json|application\/problem\+json)/i.test(contentType);
}

function encodeQueryValue(value: unknown): string[] {
  if (value === undefined || value === null) {
    return [];
  }
  if (Array.isArray(value)) {
    return value.flatMap((item) => encodeQueryValue(item));
  }
  if (typeof value === 'object') {
    return [JSON.stringify(value)];
  }
  return [String(value)];
}

export function extractCollectionElements(payload: unknown): unknown[] {
  if (!payload || typeof payload !== 'object') {
    return [];
  }

  const embedded = (payload as Record<string, unknown>)._embedded;
  if (!embedded || typeof embedded !== 'object') {
    return [];
  }

  const elements = (embedded as Record<string, unknown>).elements;
  return Array.isArray(elements) ? elements : [];
}

export class OpenProjectClient {
  constructor(
    private readonly config: AppConfig,
    private readonly logger: Logger,
  ) {}

  private requireBaseUrl(): NonNullable<AppConfig['normalizedBaseUrl']> {
    if (!this.config.normalizedBaseUrl) {
      throw new Error('OPENPROJECT_BASE_URL is required for live API requests.');
    }
    return this.config.normalizedBaseUrl;
  }

  private buildUrl(options: OpenProjectRequestOptions): URL {
    if (options.href) {
      return new URL(options.href, this.requireBaseUrl().instanceBaseUrl);
    }

    if (!options.path) {
      throw new Error('Request requires either "path" or "href".');
    }

    const base = this.requireBaseUrl();
    if (options.path.startsWith('http://') || options.path.startsWith('https://')) {
      return new URL(options.path);
    }
    if (options.path.startsWith('/api/')) {
      return new URL(options.path, base.instanceBaseUrl);
    }
    if (options.path.startsWith('/')) {
      return new URL(options.path, base.apiBaseUrl);
    }
    return new URL(options.path, `${base.apiBaseUrl}/`);
  }

  private createHeaders(extraHeaders: Record<string, string> = {}, hasBody = false): Headers {
    const headers = new Headers({
      Accept: 'application/hal+json, application/json',
      'User-Agent': this.config.userAgent,
      ...buildOpenProjectAuthHeaders({
        authMode: this.config.authMode,
        apiToken: this.config.apiToken,
        basicUsername: this.config.basicUsername,
      }),
      ...extraHeaders,
    });

    if (hasBody && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    return headers;
  }

  async request<T = unknown>(options: OpenProjectRequestOptions): Promise<OpenProjectResponse<T>> {
    const method = (options.method ?? 'GET').toUpperCase();
    const url = this.buildUrl(options);
    const safeMethod = ['GET', 'HEAD', 'OPTIONS'].includes(method);

    for (const [key, value] of Object.entries(options.query ?? {})) {
      for (const encoded of encodeQueryValue(value)) {
        url.searchParams.append(key, encoded);
      }
    }

    const hasBody = options.body !== undefined;
    const requestInit: RequestInit = {
      method,
      headers: this.createHeaders(options.headers, hasBody),
      body: hasBody ? JSON.stringify(options.body) : undefined,
      signal: AbortSignal.timeout(this.config.httpTimeoutMs),
    };

    for (let attempt = 0; attempt <= this.config.maxRetries; attempt += 1) {
      try {
        const response = await fetch(url, requestInit);
        if (!response.ok) {
          const text = await response.text();
          if (safeMethod && isRetryableStatus(response.status) && attempt < this.config.maxRetries) {
            await sleep(150 * (attempt + 1));
            continue;
          }
          throw new Error(`OpenProject request failed with ${response.status}: ${this.logger.redact(text)}`);
        }

        const contentType = response.headers.get('content-type');
        const data = isJsonLikeContentType(contentType)
          ? ((await response.json()) as T)
          : ((await response.text()) as T);

        return {
          status: response.status,
          headers: Object.fromEntries(response.headers.entries()),
          data,
        };
      } catch (error) {
        if (attempt >= this.config.maxRetries || !safeMethod) {
          throw error;
        }
        this.logger.warn('Retrying transient OpenProject request failure', {
          attempt: attempt + 1,
          method,
          url: url.toString(),
          error: error instanceof Error ? error.message : String(error),
        });
        await sleep(150 * (attempt + 1));
      }
    }

    throw new Error('Unreachable request state');
  }

  async requestAllPages(
    options: OpenProjectRequestOptions,
    maxPages = 25,
  ): Promise<OpenProjectResponse<Record<string, unknown>>> {
    const first = await this.request<Record<string, unknown>>(options);
    let current = first.data;
    let nextHref =
      ((current._links as Record<string, unknown> | undefined)?.nextByOffset as Record<string, unknown> | undefined)?.href;
    const elements = [...extractCollectionElements(current)];
    let pages = 1;

    while (typeof nextHref === 'string' && nextHref && pages < maxPages) {
      const next = await this.request<Record<string, unknown>>({ href: nextHref });
      pages += 1;
      current = next.data;
      elements.push(...extractCollectionElements(current));
      nextHref =
        ((current._links as Record<string, unknown> | undefined)?.nextByOffset as Record<string, unknown> | undefined)
          ?.href;
    }

    const merged = {
      ...first.data,
      count: elements.length,
      total:
        typeof (first.data as Record<string, unknown>).total === 'number'
          ? (first.data as Record<string, unknown>).total
          : elements.length,
      _embedded: {
        ...((first.data as Record<string, unknown>)._embedded as Record<string, unknown> | undefined),
        elements,
      },
    };

    return {
      ...first,
      data: merged,
    };
  }
}

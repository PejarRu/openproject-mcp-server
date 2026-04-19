import type { AppConfig } from '../config/env.js';
import type { Logger } from '../logging/logger.js';
import type { OpenApiCatalog, OperationCandidate } from '../openapi/catalog.js';
import type { ApiOperationDescriptor } from '../openapi/types.js';
import { assertWriteAllowed } from './write-gating.js';
import type { OpenProjectClient } from './client.js';

export interface InvocationServices {
  config: AppConfig;
  logger: Logger;
  catalog: OpenApiCatalog;
  client: OpenProjectClient;
}

export interface InvocationInput {
  operationId?: string;
  path?: string;
  method?: string;
  pathParams?: Record<string, unknown>;
  query?: Record<string, unknown>;
  headerParams?: Record<string, unknown>;
  body?: unknown;
  paginateAll?: boolean;
}

function fillPathTemplate(path: string, pathParams: Record<string, unknown> = {}): string {
  return path.replace(/\{([^}]+)\}/g, (_, key: string) => {
    const value = pathParams[key];
    if (value === undefined || value === null) {
      throw new Error(`Missing required path parameter "${key}".`);
    }
    return encodeURIComponent(String(value));
  });
}

export function resolveOperationOrThrow(
  catalog: OpenApiCatalog,
  input: Pick<InvocationInput, 'operationId' | 'path' | 'method'>,
): ApiOperationDescriptor {
  const operation = catalog.resolveOperation(input);
  if (!operation) {
    throw new Error(
      input.operationId
        ? `Operation "${input.operationId}" is not present in the loaded OpenAPI spec.`
        : `Operation ${input.method?.toUpperCase()} ${input.path} is not present in the loaded OpenAPI spec.`,
    );
  }
  return operation;
}

export function resolveFromCandidatesOrThrow(catalog: OpenApiCatalog, label: string, candidates: OperationCandidate[]): ApiOperationDescriptor {
  const operation = catalog.resolveFirst(candidates);
  if (!operation) {
    throw new Error(
      `${label} is not supported by the loaded OpenProject spec. Checked candidates: ${candidates
        .map((candidate) => candidate.operationId ?? `${candidate.method} ${candidate.path}`)
        .join(', ')}`,
    );
  }
  return operation;
}

export async function invokeCatalogOperation(
  services: InvocationServices,
  input: InvocationInput,
): Promise<{
  operation: ApiOperationDescriptor;
  status: number;
  data: unknown;
}> {
  const operation = resolveOperationOrThrow(services.catalog, input);
  assertWriteAllowed(operation.method, services.config.writeEnabled, operation.operationId);

  const validationIssues = services.catalog.validateInvocationInput(operation, {
    pathParams: input.pathParams,
    query: input.query,
    headerParams: input.headerParams,
    body: input.body,
  });
  if (validationIssues.length > 0) {
    throw new Error(
      `Invocation validation failed for ${operation.operationId}: ${validationIssues
        .map((issue) => `${issue.location} ${issue.message}`)
        .join('; ')}`,
    );
  }

  const request = {
    method: operation.method,
    path: fillPathTemplate(operation.path, input.pathParams),
    query: input.query,
    headers: input.headerParams as Record<string, string> | undefined,
    body: input.body,
  };

  const response =
    input.paginateAll && operation.method === 'GET'
      ? await services.client.requestAllPages(request)
      : await services.client.request(request);

  return {
    operation,
    status: response.status,
    data: response.data,
  };
}

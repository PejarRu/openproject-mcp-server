import AjvImport, { type ValidateFunction } from 'ajv';
import addFormatsImport from 'ajv-formats';

import type {
  ApiOperationDescriptor,
  ApiParameterDescriptor,
  ApiSchemaDescriptor,
  HttpMethod,
  OpenApiDocument,
  OperationObject,
  ParameterObject,
  PathItemObject,
  RequestBodyObject,
  SchemaObject,
} from './types.js';
import { isWriteMethod } from '../openproject/write-gating.js';

const HTTP_METHODS: HttpMethod[] = ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS', 'HEAD'];
type AjvLike = {
  compile(schema: object): ValidateFunction;
};
const AjvCtor = AjvImport as unknown as new (options: Record<string, unknown>) => AjvLike;
const addFormats = addFormatsImport as unknown as (ajv: AjvLike) => void;

export interface OperationResolutionInput {
  operationId?: string;
  path?: string;
  method?: string;
}

export interface OperationCandidate {
  operationId?: string;
  path?: string;
  method?: HttpMethod;
}

interface OperationRecord {
  descriptor: ApiOperationDescriptor;
  rawOperation: OperationObject;
  dereferencedOperation: OperationObject;
  rawPathItem: PathItemObject;
  dereferencedPathItem: PathItemObject;
}

export interface ValidationIssue {
  location: 'pathParams' | 'query' | 'headerParams' | 'body';
  message: string;
}

function dedupeParameters(
  pathParameters: ParameterObject[] = [],
  operationParameters: ParameterObject[] = [],
): ParameterObject[] {
  const byKey = new Map<string, ParameterObject>();
  for (const parameter of pathParameters) {
    byKey.set(`${parameter.in}:${parameter.name}`, parameter);
  }
  for (const parameter of operationParameters) {
    byKey.set(`${parameter.in}:${parameter.name}`, parameter);
  }
  return [...byKey.values()];
}

function resourceFromPath(path: string): string {
  const segments = path.split('/').filter(Boolean);
  return segments[2] ?? segments[1] ?? 'root';
}

function normalizeOperationId(path: string, method: HttpMethod, explicit?: string): string {
  if (explicit) {
    return explicit;
  }
  return `${method.toLowerCase()}_${path
    .replace(/^\/+/, '')
    .replace(/[{}]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '_')}`;
}

function schemaForParameterLocation(parameters: ApiParameterDescriptor[], location: ApiParameterDescriptor['in']): SchemaObject | undefined {
  const scoped = parameters.filter((parameter) => parameter.in === location);
  if (scoped.length === 0) {
    return undefined;
  }

  return {
    type: 'object',
    properties: Object.fromEntries(scoped.map((parameter) => [parameter.name, parameter.schema ?? {}])),
    required: scoped.filter((parameter) => parameter.required).map((parameter) => parameter.name),
    additionalProperties: false,
  };
}

function normalizeValuesForSchema(
  schema: SchemaObject | undefined,
  input: Record<string, unknown>,
  stringifyObjects: boolean,
): Record<string, unknown> {
  if (!schema?.properties) {
    return input;
  }

  const output: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    const propertySchema = schema.properties?.[key];
    const expectsString = propertySchema?.type === 'string' || propertySchema?.type === undefined;
    if (expectsString && typeof value === 'object' && value !== null) {
      output[key] = stringifyObjects ? JSON.stringify(value) : String(value);
    } else if (expectsString && typeof value !== 'string') {
      output[key] = String(value);
    } else {
      output[key] = value;
    }
  }
  return output;
}

function formatAjvErrors(validate: ValidateFunction): string[] {
  return (validate.errors ?? []).map((error) => {
    const path = error.instancePath || '(root)';
    return `${path} ${error.message ?? 'is invalid'}`.trim();
  });
}

export class OpenApiCatalog {
  private readonly operationsById = new Map<string, OperationRecord>();
  private readonly operationsBySignature = new Map<string, OperationRecord>();
  private readonly schemasByName = new Map<string, ApiSchemaDescriptor>();
  private readonly ajv: AjvLike;
  private readonly validatorCache = new Map<string, ValidateFunction>();

  constructor(
    private readonly rawSpec: OpenApiDocument,
    private readonly dereferencedSpec: OpenApiDocument,
  ) {
    this.ajv = new AjvCtor({
      allErrors: true,
      strict: false,
      allowUnionTypes: true,
    });
    addFormats(this.ajv);
    this.index();
  }

  private index(): void {
    for (const [name, schema] of Object.entries(this.rawSpec.components?.schemas ?? {})) {
      this.schemasByName.set(name, {
        name,
        schema,
        description: schema.description,
      });
    }

    for (const [path, rawPathItem] of Object.entries(this.rawSpec.paths ?? {})) {
      const dereferencedPathItem = (this.dereferencedSpec.paths ?? {})[path] ?? rawPathItem;
      for (const method of HTTP_METHODS) {
        const lowerMethod = method.toLowerCase() as keyof PathItemObject;
        const rawOperation = rawPathItem[lowerMethod] as OperationObject | undefined;
        const dereferencedOperation = dereferencedPathItem[lowerMethod] as OperationObject | undefined;
        if (!rawOperation || !dereferencedOperation) {
          continue;
        }

        const parameters = dedupeParameters(rawPathItem.parameters, rawOperation.parameters).map<ApiParameterDescriptor>(
          (parameter) => ({
            name: parameter.name,
            in: parameter.in,
            required: Boolean(parameter.required),
            description: parameter.description,
            schema: parameter.schema,
          }),
        );

        const descriptor: ApiOperationDescriptor = {
          operationId: normalizeOperationId(path, method, rawOperation.operationId),
          method,
          path,
          resource: resourceFromPath(path),
          summary: rawOperation.summary,
          description: rawOperation.description,
          tags: rawOperation.tags ?? [],
          deprecated: Boolean(rawOperation.deprecated),
          write: isWriteMethod(method),
          parameters,
          requestBody: rawOperation.requestBody
            ? {
                required: Boolean((rawOperation.requestBody as RequestBodyObject).required),
                description: (rawOperation.requestBody as RequestBodyObject).description,
                contentTypes: Object.keys((rawOperation.requestBody as RequestBodyObject).content ?? {}),
              }
            : undefined,
          responseCodes: Object.keys(rawOperation.responses ?? {}),
        };

        const record: OperationRecord = {
          descriptor,
          rawOperation,
          dereferencedOperation,
          rawPathItem,
          dereferencedPathItem,
        };

        this.operationsById.set(descriptor.operationId, record);
        this.operationsBySignature.set(`${method} ${path}`, record);
      }
    }
  }

  get info(): OpenApiDocument['info'] {
    return this.rawSpec.info;
  }

  listSchemas(): ApiSchemaDescriptor[] {
    return [...this.schemasByName.values()].sort((left, right) => left.name.localeCompare(right.name));
  }

  getSchema(name: string): ApiSchemaDescriptor | undefined {
    return this.schemasByName.get(name);
  }

  listOperations(): ApiOperationDescriptor[] {
    return [...this.operationsById.values()]
      .map((record) => record.descriptor)
      .sort((left, right) => left.operationId.localeCompare(right.operationId));
  }

  getCatalog(options?: {
    tag?: string;
    method?: string;
    path?: string;
    resource?: string;
    includeWrites?: boolean;
    limit?: number;
    offset?: number;
  }): {
    info: OpenApiDocument['info'];
    operationCount: number;
    schemaCount: number;
    operations: ApiOperationDescriptor[];
    schemaNames: string[];
  } {
    const operations = this.searchOperations({
      query: undefined,
      tag: options?.tag,
      method: options?.method,
      path: options?.path,
      resource: options?.resource,
      includeWrites: options?.includeWrites,
      limit: options?.limit,
      offset: options?.offset,
    });

    return {
      info: this.info,
      operationCount: this.operationsById.size,
      schemaCount: this.schemasByName.size,
      operations,
      schemaNames: this.listSchemas().map((schema) => schema.name),
    };
  }

  searchOperations(options: {
    query?: string;
    tag?: string;
    method?: string;
    path?: string;
    resource?: string;
    includeWrites?: boolean;
    limit?: number;
    offset?: number;
  }): ApiOperationDescriptor[] {
    const query = options.query?.toLowerCase();
    const filtered = this.listOperations().filter((operation) => {
      if (options.includeWrites === false && operation.write) {
        return false;
      }
      if (options.method && operation.method !== options.method.toUpperCase()) {
        return false;
      }
      if (options.tag && !operation.tags.some((tag) => tag.toLowerCase().includes(options.tag!.toLowerCase()))) {
        return false;
      }
      if (options.resource && !operation.resource.toLowerCase().includes(options.resource.toLowerCase())) {
        return false;
      }
      if (options.path && !operation.path.toLowerCase().includes(options.path.toLowerCase())) {
        return false;
      }
      if (!query) {
        return true;
      }
      const haystack = [
        operation.operationId,
        operation.path,
        operation.method,
        operation.summary ?? '',
        operation.description ?? '',
        ...operation.tags,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });

    const offset = options.offset ?? 0;
    const limit = options.limit ?? filtered.length;
    return filtered.slice(offset, offset + limit);
  }

  resolveOperation(input: OperationResolutionInput): ApiOperationDescriptor | undefined {
    if (input.operationId) {
      return this.operationsById.get(input.operationId)?.descriptor;
    }
    if (input.path && input.method) {
      return this.operationsBySignature.get(`${input.method.toUpperCase()} ${input.path}`)?.descriptor;
    }
    return undefined;
  }

  resolveFirst(candidates: OperationCandidate[]): ApiOperationDescriptor | undefined {
    for (const candidate of candidates) {
      const resolved = this.resolveOperation(candidate);
      if (resolved) {
        return resolved;
      }
    }
    return undefined;
  }

  getOperationRecord(input: OperationResolutionInput): OperationRecord | undefined {
    if (input.operationId) {
      return this.operationsById.get(input.operationId);
    }
    if (input.path && input.method) {
      return this.operationsBySignature.get(`${input.method.toUpperCase()} ${input.path}`);
    }
    return undefined;
  }

  validateInvocationInput(
    operation: ApiOperationDescriptor,
    input: {
      pathParams?: Record<string, unknown>;
      query?: Record<string, unknown>;
      headerParams?: Record<string, unknown>;
      body?: unknown;
    },
  ): ValidationIssue[] {
    const record = this.getOperationRecord({
      operationId: operation.operationId,
    });
    if (!record) {
      return [{ location: 'body', message: `Operation ${operation.operationId} is not indexed.` }];
    }

    const issues: ValidationIssue[] = [];
    const scopedSchemas = {
      pathParams: schemaForParameterLocation(operation.parameters, 'path'),
      query: schemaForParameterLocation(operation.parameters, 'query'),
      headerParams: schemaForParameterLocation(operation.parameters, 'header'),
    };

    for (const [location, values] of Object.entries({
      pathParams: input.pathParams,
      query: input.query,
      headerParams: input.headerParams,
    }) as Array<[Exclude<ValidationIssue['location'], 'body'>, Record<string, unknown> | undefined]>) {
      const schema = scopedSchemas[location];
      if (!schema || !values) {
        continue;
      }

      const normalizedValues = normalizeValuesForSchema(schema, values, location === 'query');
      const validator = this.getValidator(`${operation.operationId}:${location}`, schema);
      if (!validator(normalizedValues)) {
        for (const error of formatAjvErrors(validator)) {
          issues.push({ location, message: error });
        }
      }
    }

    const bodySchema = this.getJsonRequestBodySchema(record);
    if (bodySchema) {
      const validator = this.getValidator(`${operation.operationId}:body`, bodySchema);
      if (input.body === undefined || input.body === null) {
        if (record.descriptor.requestBody?.required) {
          issues.push({ location: 'body', message: 'Body is required.' });
        }
      } else if (!validator(input.body)) {
        for (const error of formatAjvErrors(validator)) {
          issues.push({ location: 'body', message: error });
        }
      }
    }

    return issues;
  }

  private getJsonRequestBodySchema(record: OperationRecord): SchemaObject | undefined {
    const content = (record.dereferencedOperation.requestBody as RequestBodyObject | undefined)?.content;
    if (!content) {
      return undefined;
    }

    const preferred = ['application/json', 'application/hal+json'];
    for (const contentType of preferred) {
      if (content[contentType]?.schema) {
        return content[contentType].schema;
      }
    }

    const genericJson = Object.entries(content).find(([contentType]) => contentType.includes('json'));
    return genericJson?.[1]?.schema;
  }

  private getValidator(cacheKey: string, schema: SchemaObject): ValidateFunction {
    const existing = this.validatorCache.get(cacheKey);
    if (existing) {
      return existing;
    }

    const validator = this.ajv.compile(schema);
    this.validatorCache.set(cacheKey, validator);
    return validator;
  }
}

export type HttpMethod =
  | 'GET'
  | 'POST'
  | 'PATCH'
  | 'PUT'
  | 'DELETE'
  | 'OPTIONS'
  | 'HEAD';

export type JsonValue =
  | null
  | boolean
  | number
  | string
  | JsonValue[]
  | { [key: string]: JsonValue };

export type JsonObject = Record<string, unknown>;

export interface OpenApiInfo {
  title?: string;
  version?: string;
  description?: string;
}

export interface SchemaObject extends JsonObject {
  $ref?: string;
  type?: string | string[];
  properties?: Record<string, SchemaObject>;
  required?: string[];
  items?: SchemaObject;
  description?: string;
}

export interface ParameterObject extends JsonObject {
  name: string;
  in: 'path' | 'query' | 'header' | 'cookie';
  required?: boolean;
  description?: string;
  schema?: SchemaObject;
}

export interface RequestBodyObject extends JsonObject {
  required?: boolean;
  description?: string;
  content?: Record<string, { schema?: SchemaObject }>;
}

export interface OperationObject extends JsonObject {
  operationId?: string;
  summary?: string;
  description?: string;
  tags?: string[];
  deprecated?: boolean;
  parameters?: ParameterObject[];
  requestBody?: RequestBodyObject;
  responses?: Record<string, JsonObject>;
}

export interface PathItemObject extends JsonObject {
  parameters?: ParameterObject[];
  get?: OperationObject;
  post?: OperationObject;
  patch?: OperationObject;
  put?: OperationObject;
  delete?: OperationObject;
  options?: OperationObject;
  head?: OperationObject;
}

export interface OpenApiDocument extends JsonObject {
  openapi?: string;
  info?: OpenApiInfo;
  servers?: Array<{ url?: string; description?: string }>;
  paths?: Record<string, PathItemObject>;
  components?: {
    schemas?: Record<string, SchemaObject>;
  };
}

export interface ApiParameterDescriptor {
  name: string;
  in: 'path' | 'query' | 'header' | 'cookie';
  required: boolean;
  description?: string;
  schema?: SchemaObject;
}

export interface ApiRequestBodyDescriptor {
  required: boolean;
  description?: string;
  contentTypes: string[];
}

export interface ApiOperationDescriptor {
  operationId: string;
  method: HttpMethod;
  path: string;
  resource: string;
  summary?: string;
  description?: string;
  tags: string[];
  deprecated: boolean;
  write: boolean;
  parameters: ApiParameterDescriptor[];
  requestBody?: ApiRequestBodyDescriptor;
  responseCodes: string[];
}

export interface ApiSchemaDescriptor {
  name: string;
  schema: SchemaObject;
  description?: string;
}

export interface LoadedOpenApiSpec {
  sourceType: 'file' | 'url' | 'discovery';
  sourceLocation: string;
  rawDocument: OpenApiDocument;
  dereferencedDocument: OpenApiDocument;
  loadedAt: string;
}

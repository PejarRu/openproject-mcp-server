import { z } from 'zod/v4';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import type { AppServices } from '../../server/services.js';
import { extractCollectionElements } from '../../openproject/client.js';
import { invokeCatalogOperation, resolveFromCandidatesOrThrow } from '../../openproject/invoke.js';

const idSchema = z.union([z.string(), z.number()]);
const jsonObjectSchema = z.record(z.string(), z.unknown());
const jsonLikeSchema = z.union([z.string(), z.number(), z.boolean(), z.null(), jsonObjectSchema, z.array(z.unknown())]);

function stringifyMaybeJson(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

function toolSuccess(structuredContent: unknown, label: string) {
  const normalizedStructuredContent: Record<string, unknown> = {
    label,
    data: structuredContent,
  };
  return {
    content: [
      {
        type: 'text' as const,
        text: `${label}\n${stringifyMaybeJson(structuredContent)}`,
      },
    ],
    structuredContent: normalizedStructuredContent,
  };
}

function normalizeQueryValue(value: unknown): unknown {
  if (Array.isArray(value) || (value && typeof value === 'object')) {
    return JSON.stringify(value);
  }
  return value;
}

function buildListQuery(args: {
  pageSize?: number;
  offset?: number;
  filters?: unknown;
  sortBy?: unknown;
  search?: string;
}): Record<string, unknown> {
  const query: Record<string, unknown> = {};
  if (args.pageSize !== undefined) {
    query.pageSize = args.pageSize;
  }
  if (args.offset !== undefined) {
    query.offset = args.offset;
  }
  if (args.filters !== undefined) {
    query.filters = normalizeQueryValue(args.filters);
  }
  if (args.sortBy !== undefined) {
    query.sortBy = normalizeQueryValue(args.sortBy);
  }
  if (args.search) {
    query.search = args.search;
  }
  return query;
}

function minimalProjectBody(args: {
  name?: string;
  identifier?: string;
  description?: string;
  body?: Record<string, unknown>;
}): Record<string, unknown> {
  if (args.body) {
    return args.body;
  }

  const body: Record<string, unknown> = {};
  if (args.name) {
    body.name = args.name;
  }
  if (args.identifier) {
    body.identifier = args.identifier;
  }
  if (args.description) {
    body.description = { raw: args.description };
  }
  return body;
}

function minimalWorkPackageBody(args: {
  subject?: string;
  description?: string;
  body?: Record<string, unknown>;
}): Record<string, unknown> {
  if (args.body) {
    return args.body;
  }

  const body: Record<string, unknown> = {};
  if (args.subject) {
    body.subject = args.subject;
  }
  if (args.description) {
    body.description = { raw: args.description };
  }
  return body;
}

export function registerTools(server: McpServer, services: AppServices): void {
  server.registerTool(
    'get_api_catalog',
    {
      title: 'Get API Catalog',
      description: 'List indexed OpenProject API operations and schema names from the loaded OpenAPI spec.',
      inputSchema: {
        tag: z.string().optional(),
        method: z.string().optional(),
        path: z.string().optional(),
        resource: z.string().optional(),
        includeWrites: z.boolean().optional().default(true),
        limit: z.number().int().positive().max(500).optional(),
        offset: z.number().int().min(0).optional().default(0),
      },
    },
    async (args) =>
      toolSuccess(
        services.catalog.getCatalog(args),
        `Catalog indexed from ${services.spec.sourceType}:${services.spec.sourceLocation}`,
      ),
  );

  server.registerTool(
    'search_api_operations',
    {
      title: 'Search API Operations',
      description: 'Search API operations by text, tag, method, path, or resource.',
      inputSchema: {
        query: z.string().optional(),
        tag: z.string().optional(),
        method: z.string().optional(),
        path: z.string().optional(),
        resource: z.string().optional(),
        includeWrites: z.boolean().optional().default(true),
        limit: z.number().int().positive().max(200).optional(),
        offset: z.number().int().min(0).optional().default(0),
      },
    },
    async (args) => toolSuccess(services.catalog.searchOperations(args), 'Matching operations'),
  );

  server.registerTool(
    'get_api_operation',
    {
      title: 'Get API Operation',
      description: 'Get full detail for a specific OpenProject API operation by operationId or path+method.',
      inputSchema: {
        operationId: z.string().optional(),
        path: z.string().optional(),
        method: z.string().optional(),
      },
    },
    async (args) => {
      const operation = services.catalog.resolveOperation(args);
      if (!operation) {
        throw new Error('No matching operation found.');
      }
      return toolSuccess(operation, `Resolved operation ${operation.operationId}`);
    },
  );

  server.registerTool(
    'get_api_schema',
    {
      title: 'Get API Schema',
      description: 'Get a named schema from the loaded OpenProject OpenAPI spec.',
      inputSchema: {
        schemaName: z.string(),
      },
    },
    async ({ schemaName }) => {
      const schema = services.catalog.getSchema(schemaName);
      if (!schema) {
        throw new Error(`Schema "${schemaName}" not found.`);
      }
      return toolSuccess(schema, `Schema ${schemaName}`);
    },
  );

  server.registerTool(
    'invoke_api_operation',
    {
      title: 'Invoke API Operation',
      description: 'Generic OpenProject API executor using the indexed OpenAPI operation catalog.',
      inputSchema: {
        operationId: z.string().optional(),
        path: z.string().optional(),
        method: z.string().optional(),
        pathParams: jsonObjectSchema.optional(),
        query: jsonObjectSchema.optional(),
        headerParams: z.record(z.string(), z.string()).optional(),
        body: jsonLikeSchema.optional(),
        paginateAll: z.boolean().optional().default(false),
      },
    },
    async (args) => {
      const result = await invokeCatalogOperation(services, args);
      return toolSuccess(result, `Invoked ${result.operation.operationId}`);
    },
  );

  server.registerTool(
    'list_projects',
    {
      title: 'List Projects',
      description: 'List projects from OpenProject.',
      inputSchema: {
        pageSize: z.number().int().positive().max(500).optional(),
        offset: z.number().int().positive().optional(),
        filters: z.unknown().optional(),
        sortBy: z.unknown().optional(),
      },
    },
    async (args) => {
      const operation = resolveFromCandidatesOrThrow(services.catalog, 'list_projects', [
        { operationId: 'list_projects' },
        { path: '/api/v3/projects', method: 'GET' },
      ]);
      const result = await invokeCatalogOperation(services, {
        operationId: operation.operationId,
        query: buildListQuery(args),
      });
      return toolSuccess(result, 'Projects');
    },
  );

  server.registerTool(
    'get_project',
    {
      title: 'Get Project',
      description: 'Get a single project by id or identifier.',
      inputSchema: {
        id: idSchema,
      },
    },
    async ({ id }) => {
      const operation = resolveFromCandidatesOrThrow(services.catalog, 'get_project', [
        { operationId: 'View_project' },
        { path: '/api/v3/projects/{id}', method: 'GET' },
      ]);
      const result = await invokeCatalogOperation(services, {
        operationId: operation.operationId,
        pathParams: { id },
      });
      return toolSuccess(result, `Project ${id}`);
    },
  );

  server.registerTool(
    'list_work_packages',
    {
      title: 'List Work Packages',
      description: 'List work packages globally or scoped to a project.',
      inputSchema: {
        projectId: idSchema.optional(),
        pageSize: z.number().int().positive().max(500).optional(),
        offset: z.number().int().positive().optional(),
        filters: z.unknown().optional(),
        sortBy: z.unknown().optional(),
      },
    },
    async (args) => {
      const candidates = args.projectId
        ? [{ path: '/api/v3/projects/{id}/work_packages', method: 'GET' as const }]
        : [
            { operationId: 'list_work_packages' },
            { path: '/api/v3/work_packages', method: 'GET' as const },
          ];
      const operation = resolveFromCandidatesOrThrow(services.catalog, 'list_work_packages', candidates);
      const result = await invokeCatalogOperation(services, {
        operationId: operation.operationId,
        pathParams: args.projectId ? { id: args.projectId } : undefined,
        query: buildListQuery(args),
      });
      return toolSuccess(result, 'Work packages');
    },
  );

  server.registerTool(
    'get_work_package',
    {
      title: 'Get Work Package',
      description: 'Get a single work package.',
      inputSchema: {
        id: idSchema,
      },
    },
    async ({ id }) => {
      const operation = resolveFromCandidatesOrThrow(services.catalog, 'get_work_package', [
        { operationId: 'view_work_package' },
        { path: '/api/v3/work_packages/{id}', method: 'GET' },
      ]);
      const result = await invokeCatalogOperation(services, {
        operationId: operation.operationId,
        pathParams: { id },
      });
      return toolSuccess(result, `Work package ${id}`);
    },
  );

  server.registerTool(
    'search_work_packages',
    {
      title: 'Search Work Packages',
      description: 'Search work packages using query text and/or filters.',
      inputSchema: {
        search: z.string().optional(),
        projectId: idSchema.optional(),
        pageSize: z.number().int().positive().max(500).optional(),
        offset: z.number().int().positive().optional(),
        filters: z.unknown().optional(),
        sortBy: z.unknown().optional(),
        paginateAll: z.boolean().optional().default(false),
      },
    },
    async (args) => {
      const candidates = args.projectId
        ? [{ path: '/api/v3/projects/{id}/work_packages', method: 'GET' as const }]
        : [
            { operationId: 'list_work_packages' },
            { path: '/api/v3/work_packages', method: 'GET' as const },
          ];
      const operation = resolveFromCandidatesOrThrow(services.catalog, 'search_work_packages', candidates);
      const query = buildListQuery(args);
      const result = await invokeCatalogOperation(services, {
        operationId: operation.operationId,
        pathParams: args.projectId ? { id: args.projectId } : undefined,
        query,
        paginateAll: args.paginateAll,
      });
      return toolSuccess(result, 'Search results');
    },
  );

  server.registerTool(
    'list_users',
    {
      title: 'List Users',
      description: 'List users.',
      inputSchema: {
        pageSize: z.number().int().positive().max(500).optional(),
        offset: z.number().int().positive().optional(),
        filters: z.unknown().optional(),
        sortBy: z.unknown().optional(),
      },
    },
    async (args) => {
      const operation = resolveFromCandidatesOrThrow(services.catalog, 'list_users', [
        { path: '/api/v3/users', method: 'GET' },
      ]);
      const result = await invokeCatalogOperation(services, {
        operationId: operation.operationId,
        query: buildListQuery(args),
      });
      return toolSuccess(result, 'Users');
    },
  );

  server.registerTool(
    'get_user',
    {
      title: 'Get User',
      description: 'Get a single user.',
      inputSchema: {
        id: idSchema,
      },
    },
    async ({ id }) => {
      const operation = resolveFromCandidatesOrThrow(services.catalog, 'get_user', [
        { path: '/api/v3/users/{id}', method: 'GET' },
      ]);
      const result = await invokeCatalogOperation(services, {
        operationId: operation.operationId,
        pathParams: { id },
      });
      return toolSuccess(result, `User ${id}`);
    },
  );

  server.registerTool(
    'list_queries',
    {
      title: 'List Queries',
      description: 'List saved queries.',
      inputSchema: {
        pageSize: z.number().int().positive().max(500).optional(),
        offset: z.number().int().positive().optional(),
        filters: z.unknown().optional(),
        sortBy: z.unknown().optional(),
      },
    },
    async (args) => {
      const operation = resolveFromCandidatesOrThrow(services.catalog, 'list_queries', [
        { operationId: 'List_queries' },
        { path: '/api/v3/queries', method: 'GET' },
      ]);
      const result = await invokeCatalogOperation(services, {
        operationId: operation.operationId,
        query: buildListQuery(args),
      });
      return toolSuccess(result, 'Queries');
    },
  );

  server.registerTool(
    'run_query',
    {
      title: 'Run Query',
      description: 'Run a saved query by following its results link.',
      inputSchema: {
        id: idSchema,
        pageSize: z.number().int().positive().max(500).optional(),
        offset: z.number().int().positive().optional(),
      },
    },
    async ({ id, pageSize, offset }) => {
      const queryResponse = await invokeCatalogOperation(services, {
        path: '/api/v3/queries/{id}',
        method: 'GET',
        pathParams: { id },
      });

      const queryData = queryResponse.data as Record<string, unknown>;
      const resultsHref =
        ((queryData._links as Record<string, unknown> | undefined)?.results as Record<string, unknown> | undefined)?.href;
      if (typeof resultsHref !== 'string') {
        throw new Error(`Query ${id} does not expose a results link.`);
      }

      const results = await services.client.request({
        href: resultsHref,
        query: {
          ...(pageSize !== undefined ? { pageSize } : {}),
          ...(offset !== undefined ? { offset } : {}),
        },
      });

      return toolSuccess(
        {
          query: queryData,
          results: results.data,
          count: extractCollectionElements(results.data).length,
        },
        `Query ${id} results`,
      );
    },
  );

  const simpleCollections: Array<{
    name: string;
    description: string;
    candidates: Array<{ operationId?: string; path: string; method: 'GET' }>;
    title: string;
    extraPathParams?: (args: Record<string, unknown>) => Record<string, unknown> | undefined;
  }> = [
    {
      name: 'list_types',
      title: 'List Types',
      description: 'List work package types globally or for a project.',
      candidates: [
        { operationId: 'List_all_Types', path: '/api/v3/types', method: 'GET' },
        { path: '/api/v3/projects/{id}/types', method: 'GET' },
      ],
      extraPathParams: (args) => (args.projectId ? { id: args.projectId } : undefined),
    },
    {
      name: 'list_statuses',
      title: 'List Statuses',
      description: 'List statuses.',
      candidates: [{ operationId: 'list_statuses', path: '/api/v3/statuses', method: 'GET' }],
    },
    {
      name: 'list_priorities',
      title: 'List Priorities',
      description: 'List priorities.',
      candidates: [{ operationId: 'List_all_Priorities', path: '/api/v3/priorities', method: 'GET' }],
    },
    {
      name: 'list_versions',
      title: 'List Versions',
      description: 'List versions globally or for a project.',
      candidates: [
        { operationId: 'list_versions', path: '/api/v3/versions', method: 'GET' },
        { path: '/api/v3/projects/{id}/versions', method: 'GET' },
      ],
      extraPathParams: (args) => (args.projectId ? { id: args.projectId } : undefined),
    },
    {
      name: 'list_memberships',
      title: 'List Memberships',
      description: 'List memberships.',
      candidates: [{ operationId: 'list_memberships', path: '/api/v3/memberships', method: 'GET' }],
    },
    {
      name: 'list_categories',
      title: 'List Categories',
      description: 'List categories for a project.',
      candidates: [{ path: '/api/v3/projects/{id}/categories', method: 'GET' }],
      extraPathParams: (args) => ({ id: args.projectId }),
    },
    {
      name: 'list_relations',
      title: 'List Relations',
      description: 'List relations.',
      candidates: [{ operationId: 'list_relations', path: '/api/v3/relations', method: 'GET' }],
    },
    {
      name: 'list_time_entries',
      title: 'List Time Entries',
      description: 'List time entries.',
      candidates: [{ operationId: 'list_time_entries', path: '/api/v3/time_entries', method: 'GET' }],
    },
  ];

  for (const definition of simpleCollections) {
    server.registerTool(
      definition.name,
      {
        title: definition.title,
        description: definition.description,
        inputSchema: {
          projectId: idSchema.optional(),
          pageSize: z.number().int().positive().max(500).optional(),
          offset: z.number().int().positive().optional(),
          filters: z.unknown().optional(),
          sortBy: z.unknown().optional(),
        },
      },
      async (args) => {
        const pathParams = definition.extraPathParams?.(args as Record<string, unknown>);
        const candidates =
          pathParams && definition.candidates.length > 1 ? [definition.candidates[1], definition.candidates[0]] : definition.candidates;
        const operation = resolveFromCandidatesOrThrow(services.catalog, definition.name, candidates);
        const result = await invokeCatalogOperation(services, {
          operationId: operation.operationId,
          pathParams,
          query: buildListQuery(args),
        });
        return toolSuccess(result, definition.title);
      },
    );
  }

  server.registerTool(
    'create_project',
    {
      title: 'Create Project',
      description: 'Create a project. Blocked unless OPENPROJECT_WRITE_ENABLED=true.',
      inputSchema: {
        name: z.string().optional(),
        identifier: z.string().optional(),
        description: z.string().optional(),
        body: jsonObjectSchema.optional(),
      },
    },
    async (args) => {
      const operation = resolveFromCandidatesOrThrow(services.catalog, 'create_project', [
        { operationId: 'create_project' },
        { path: '/api/v3/projects', method: 'POST' },
      ]);
      const result = await invokeCatalogOperation(services, {
        operationId: operation.operationId,
        body: minimalProjectBody(args),
      });
      return toolSuccess(result, 'Project created');
    },
  );

  server.registerTool(
    'update_project',
    {
      title: 'Update Project',
      description: 'Update a project. Blocked unless OPENPROJECT_WRITE_ENABLED=true.',
      inputSchema: {
        id: idSchema,
        name: z.string().optional(),
        identifier: z.string().optional(),
        description: z.string().optional(),
        body: jsonObjectSchema.optional(),
      },
    },
    async (args) => {
      const operation = resolveFromCandidatesOrThrow(services.catalog, 'update_project', [
        { operationId: 'Update_Project' },
        { path: '/api/v3/projects/{id}', method: 'PATCH' },
      ]);
      const result = await invokeCatalogOperation(services, {
        operationId: operation.operationId,
        pathParams: { id: args.id },
        body: minimalProjectBody(args),
      });
      return toolSuccess(result, 'Project updated');
    },
  );

  server.registerTool(
    'create_work_package',
    {
      title: 'Create Work Package',
      description: 'Create a work package globally or inside a project. Blocked unless OPENPROJECT_WRITE_ENABLED=true.',
      inputSchema: {
        projectId: idSchema.optional(),
        subject: z.string().optional(),
        description: z.string().optional(),
        body: jsonObjectSchema.optional(),
      },
    },
    async (args) => {
      const candidates = args.projectId
        ? [{ path: '/api/v3/projects/{id}/work_packages', method: 'POST' as const }]
        : [
            { operationId: 'create_work_package' },
            { path: '/api/v3/work_packages', method: 'POST' as const },
          ];
      const operation = resolveFromCandidatesOrThrow(services.catalog, 'create_work_package', candidates);
      const result = await invokeCatalogOperation(services, {
        operationId: operation.operationId,
        pathParams: args.projectId ? { id: args.projectId } : undefined,
        body: minimalWorkPackageBody(args),
      });
      return toolSuccess(result, 'Work package created');
    },
  );

  server.registerTool(
    'update_work_package',
    {
      title: 'Update Work Package',
      description:
        'Update a work package. Blocked unless OPENPROJECT_WRITE_ENABLED=true.\n\n' +
        'The OpenProject API requires a `lockVersion` for optimistic concurrency control. This tool ' +
        'fetches it automatically via GET before the PATCH, so callers do not need to provide it.\n\n' +
        'To update status, type, assignee, or other linked fields, use the `body` parameter with `_links`, e.g.:\n' +
        '`{"_links": {"status": {"href": "/api/v3/statuses/<id>"}}}`',
      inputSchema: {
        id: idSchema,
        subject: z.string().optional(),
        description: z.string().optional(),
        body: jsonObjectSchema.optional(),
      },
    },
    async (args) => {
      const operation = resolveFromCandidatesOrThrow(services.catalog, 'update_work_package', [
        { operationId: 'update_work_package' },
        { path: '/api/v3/work_packages/{id}', method: 'PATCH' },
      ]);

      // OpenProject requires lockVersion (optimistic locking) in every PATCH body.
      // Auto-fetch it from the current work package so callers don't need to supply it.
      const body = minimalWorkPackageBody(args);
      if (body.lockVersion === undefined) {
        const current = await services.client.request({
          method: 'GET',
          path: `/api/v3/work_packages/${args.id}`,
        });
        const lockVersion = (current.data as Record<string, unknown>)?.lockVersion;
        if (lockVersion !== undefined) {
          body.lockVersion = lockVersion;
        }
      }

      const result = await invokeCatalogOperation(services, {
        operationId: operation.operationId,
        pathParams: { id: args.id },
        body,
      });
      return toolSuccess(result, 'Work package updated');
    },
  );

  server.registerTool(
    'create_relation',
    {
      title: 'Create Relation',
      description: 'Create a relation for a work package. Blocked unless OPENPROJECT_WRITE_ENABLED=true.',
      inputSchema: {
        workPackageId: idSchema,
        toWorkPackageId: idSchema.optional(),
        type: z.string().optional(),
        lag: z.number().int().optional(),
        body: jsonObjectSchema.optional(),
      },
    },
    async (args) => {
      const operation = resolveFromCandidatesOrThrow(services.catalog, 'create_relation', [
        { operationId: 'create_relation' },
        { path: '/api/v3/work_packages/{id}/relations', method: 'POST' },
      ]);
      const body =
        args.body ??
        ({
          ...(args.type ? { type: args.type } : {}),
          ...(args.lag !== undefined ? { lag: args.lag } : {}),
          ...(args.toWorkPackageId
            ? { _links: { to: { href: `/api/v3/work_packages/${args.toWorkPackageId}` } } }
            : {}),
        } satisfies Record<string, unknown>);
      const result = await invokeCatalogOperation(services, {
        operationId: operation.operationId,
        pathParams: { id: args.workPackageId },
        body,
      });
      return toolSuccess(result, 'Relation created');
    },
  );

  server.registerTool(
    'delete_relation',
    {
      title: 'Delete Relation',
      description: 'Delete a relation. Blocked unless OPENPROJECT_WRITE_ENABLED=true.',
      inputSchema: {
        id: idSchema,
      },
    },
    async ({ id }) => {
      const operation = resolveFromCandidatesOrThrow(services.catalog, 'delete_relation', [
        { operationId: 'delete_relation' },
        { path: '/api/v3/relations/{id}', method: 'DELETE' },
      ]);
      const result = await invokeCatalogOperation(services, {
        operationId: operation.operationId,
        pathParams: { id },
      });
      return toolSuccess(result, 'Relation deleted');
    },
  );

  server.registerTool(
    'add_project_member',
    {
      title: 'Add Project Member',
      description: 'Create a project membership. Blocked unless OPENPROJECT_WRITE_ENABLED=true.',
      inputSchema: {
        projectId: idSchema.optional(),
        principalId: idSchema.optional(),
        roleIds: z.array(idSchema).optional(),
        body: jsonObjectSchema.optional(),
      },
    },
    async (args) => {
      const operation = resolveFromCandidatesOrThrow(services.catalog, 'add_project_member', [
        { operationId: 'create_membership' },
        { path: '/api/v3/memberships', method: 'POST' },
      ]);
      const body =
        args.body ??
        ({
          _links: {
            ...(args.projectId ? { project: { href: `/api/v3/projects/${args.projectId}` } } : {}),
            ...(args.principalId ? { principal: { href: `/api/v3/users/${args.principalId}` } } : {}),
            ...(args.roleIds
              ? {
                  roles: args.roleIds.map((roleId) => ({
                    href: `/api/v3/roles/${roleId}`,
                  })),
                }
              : {}),
          },
        } satisfies Record<string, unknown>);
      const result = await invokeCatalogOperation(services, {
        operationId: operation.operationId,
        body,
      });
      return toolSuccess(result, 'Membership created');
    },
  );

  server.registerTool(
    'create_time_entry',
    {
      title: 'Create Time Entry',
      description: 'Create a time entry. Blocked unless OPENPROJECT_WRITE_ENABLED=true.',
      inputSchema: {
        hours: z.string().optional(),
        spentOn: z.string().optional(),
        comment: z.string().optional(),
        body: jsonObjectSchema.optional(),
      },
    },
    async (args) => {
      const operation = resolveFromCandidatesOrThrow(services.catalog, 'create_time_entry', [
        { operationId: 'create_time_entry' },
        { path: '/api/v3/time_entries', method: 'POST' },
      ]);
      const body =
        args.body ??
        ({
          ...(args.hours ? { hours: args.hours } : {}),
          ...(args.spentOn ? { spentOn: args.spentOn } : {}),
          ...(args.comment ? { comment: { raw: args.comment } } : {}),
        } satisfies Record<string, unknown>);
      const result = await invokeCatalogOperation(services, {
        operationId: operation.operationId,
        body,
      });
      return toolSuccess(result, 'Time entry created');
    },
  );

  server.registerTool(
    'add_work_package_comment',
    {
      title: 'Add Work Package Comment',
      description: 'Add a comment to a work package. Blocked unless OPENPROJECT_WRITE_ENABLED=true.',
      inputSchema: {
        id: idSchema,
        comment: z.string().optional(),
        body: jsonObjectSchema.optional(),
      },
    },
    async (args) => {
      const operation = resolveFromCandidatesOrThrow(services.catalog, 'add_work_package_comment', [
        { operationId: 'Comment_work_package' },
        { path: '/api/v3/work_packages/{id}/activities', method: 'POST' },
      ]);
      const body =
        args.body ??
        ({
          ...(args.comment ? { comment: { raw: args.comment } } : {}),
        } satisfies Record<string, unknown>);
      const result = await invokeCatalogOperation(services, {
        operationId: operation.operationId,
        pathParams: { id: args.id },
        body,
      });
      return toolSuccess(result, 'Comment added');
    },
  );
}

# openproject-mcp-server

Public MCP server for **OpenProject API v3**, built for self-hosted and older OpenProject installations where the newer native MCP server is unavailable, unsupported, or too limited for the job.

This project does **not** depend on OpenProject's native MCP add-on. Instead, it talks directly to the OpenProject API v3 and turns that API surface into a robust MCP server with:

- **tools** for discovery, generic execution, and common OpenProject workflows
- **resources** for stable read-only access to useful entities
- **prompts** for agent workflows like triage and project review
- an **OpenAPI-driven catalog** so the MCP can understand the API surface without hand-coding every endpoint

## Why this exists

OpenProject now ships an official MCP server in newer Enterprise/Professional setups, but that path does not help many older or self-hosted environments. This repository targets **OpenProject API v3** directly and is designed to work well with installations such as **OpenProject 14.x** that expose API v3 and its OpenAPI spec.

## Features

- Targets **OpenProject API v3**
- Supports **Bearer token** auth and **Basic auth with username `apikey`**
- Loads OpenAPI from:
  - `OPENPROJECT_OPENAPI_FILE`
  - `OPENPROJECT_OPENAPI_URL`
  - or automatic discovery from `${OPENPROJECT_BASE_URL}/api/v3/spec.json|spec.yml`
- Dereferences and indexes the spec for:
  - operation catalog
  - schema lookup
  - generic invocation
- Defaults to **read-only** mode
- Blocks `POST`, `PATCH`, `PUT`, and `DELETE` unless `OPENPROJECT_WRITE_ENABLED=true`
- Supports **stdio** transport by default
- Supports optional **Streamable HTTP** transport on loopback
- Includes unit tests, mocked integration tests, CI, and a smoke test

## Installation

```bash
npm install
```

## Configuration

Copy `.env.example` and fill in your values:

```bash
cp .env.example .env
```

### Environment variables

| Variable | Required | Default | Notes |
| --- | --- | --- | --- |
| `OPENPROJECT_BASE_URL` | Usually | - | Supports instance root like `https://openproject.example.com` or `/api/v3` form |
| `OPENPROJECT_API_TOKEN` | Recommended | - | API token only; never commit it |
| `OPENPROJECT_AUTH_MODE` | No | `bearer` | `bearer` or `basic` |
| `OPENPROJECT_BASIC_USERNAME` | No | `apikey` | Used with `OPENPROJECT_AUTH_MODE=basic` |
| `OPENPROJECT_WRITE_ENABLED` | No | `false` | Guards all writes |
| `OPENPROJECT_OPENAPI_FILE` | No | - | Local OpenAPI JSON/YAML file |
| `OPENPROJECT_OPENAPI_URL` | No | - | Remote OpenAPI JSON/YAML URL |
| `OPENPROJECT_SPEC_CACHE_DIR` | No | `.openapi-cache` | Cache for raw spec, dereferenced spec, and catalog |
| `OPENPROJECT_HTTP_TIMEOUT_MS` | No | `15000` | Request timeout |
| `OPENPROJECT_MAX_RETRIES` | No | `2` | Retries only for transient read failures |
| `MCP_TRANSPORT` | No | `stdio` | `stdio` or `http` |
| `HOST` | No | `127.0.0.1` | Used for HTTP transport |
| `PORT` | No | `3000` | Used for HTTP transport |
| `LOG_LEVEL` | No | `info` | `debug`, `info`, `warn`, `error` |

## Spec loading

The server loads the OpenProject OpenAPI spec in this order:

1. `OPENPROJECT_OPENAPI_FILE`
2. `OPENPROJECT_OPENAPI_URL`
3. discovery from the configured instance (`/api/v3/spec.json`, then `/api/v3/spec.yml`)

On load it:

1. parses JSON or YAML
2. dereferences the document
3. builds a searchable operation and schema catalog
4. writes cache artifacts under `OPENPROJECT_SPEC_CACHE_DIR`

You can refresh the cache manually:

```bash
npm run spec:refresh
```

## Running the server

### stdio (default)

```bash
MCP_TRANSPORT=stdio npm run dev
```

### HTTP / Streamable HTTP

```bash
MCP_TRANSPORT=http HOST=127.0.0.1 PORT=3000 npm run dev
```

Endpoint:

- `POST /mcp`

The HTTP transport intentionally binds to loopback by default.

## Connecting MCP clients

### Example stdio client config

```json
{
  "command": "node",
  "args": ["dist/index.js"],
  "env": {
    "OPENPROJECT_BASE_URL": "https://openproject.example.com",
    "OPENPROJECT_API_TOKEN": "opapi-CHANGE_ME",
    "OPENPROJECT_AUTH_MODE": "bearer"
  }
}
```

### Example HTTP client target

```text
http://127.0.0.1:3000/mcp
```

## MCP surface

### Tools

#### Spec / discovery

- `get_api_catalog`
- `search_api_operations`
- `get_api_operation`
- `get_api_schema`
- `invoke_api_operation`

#### Ergonomic read tools

- `list_projects`
- `get_project`
- `list_work_packages`
- `get_work_package`
- `search_work_packages`
- `list_users`
- `get_user`
- `list_queries`
- `run_query`
- `list_types`
- `list_statuses`
- `list_priorities`
- `list_versions`
- `list_memberships`
- `list_categories`
- `list_relations`
- `list_time_entries`

#### Ergonomic write tools

- `create_project`
- `update_project`
- `create_work_package`
- `update_work_package`
- `create_relation`
- `delete_relation`
- `add_project_member`
- `create_time_entry`
- `add_work_package_comment`

Write tools stay registered even if your OpenProject version does not expose a matching endpoint. In that case they fail clearly with a version/support message instead of faking support.

### Resources

- `openproject://catalog`
- `openproject://operations/{operationId}`
- `openproject://schemas/{schemaName}`
- `openproject://projects`
- `openproject://projects/{id}`
- `openproject://work-packages/{id}`
- `openproject://queries`
- `openproject://users/{id}`

### Prompts

- `project_status_report`
- `work_package_triage`
- `dependency_review`
- `weekly_project_review`
- `backlog_to_plan`

## Security

- `.env` is ignored
- write operations are disabled by default
- tokens are read only from environment variables
- logs redact obvious token patterns and auth headers
- examples use `https://openproject.example.com`
- no local hostnames or private instance details are committed

Please also read [SECURITY.md](./SECURITY.md).

## Development

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run smoke
```

## Limitations

- This project targets **API v3**, not the newer native OpenProject MCP add-on.
- Endpoint names and capabilities vary between OpenProject versions; the server degrades based on the loaded spec, but behavior still depends on what the target installation exposes.
- Request-body convenience builders for ergonomic write tools are intentionally conservative. For advanced cases, use `invoke_api_operation` with a fully specified body.

## License

MIT

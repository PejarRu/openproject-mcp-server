# openproject-mcp-server

[![CI](https://github.com/PejarRu/openproject-mcp-server/actions/workflows/ci.yml/badge.svg)](https://github.com/PejarRu/openproject-mcp-server/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![MCP](https://img.shields.io/badge/MCP-Model%20Context%20Protocol-8A2BE2)](https://modelcontextprotocol.io/)

**OpenProject MCP server** for **Claude Desktop**, **Cursor**, **Cline**, **Windsurf**, **OpenClaw**, and other **Model Context Protocol (MCP)** clients.

This project connects directly to the **OpenProject API v3** and is designed for teams that need an MCP server for:

- **self-hosted OpenProject**
- **older OpenProject versions** such as 14.x
- environments where the native OpenProject MCP add-on is unavailable
- setups that need a safer, spec-driven, API-level integration

It does **not** depend on OpenProject's newer native MCP add-on. Instead, it turns the OpenProject API v3 surface into a practical MCP server with **tools**, **resources**, **prompts**, and an **OpenAPI-driven operation catalog**.

## Why this repository exists

Many teams search for things like:

- *OpenProject MCP server*
- *OpenProject Claude Desktop integration*
- *OpenProject Cursor MCP*
- *OpenProject MCP for self-hosted installs*
- *OpenProject API v3 MCP server*

This repository targets exactly that gap.

If your OpenProject deployment exposes **API v3** but does not offer a usable native MCP integration, this server gives AI agents a structured and safer way to work with projects, work packages, users, queries, and related resources.

## Why choose this server

- **Built for real OpenProject API v3 deployments**, not just greenfield demos
- **Works with self-hosted and older installations**
- **Spec-driven**: loads, dereferences, and indexes the OpenAPI document
- **Safe by default**: write operations are disabled unless you explicitly enable them
- **Not tied to a single MCP client**: works with stdio and optional HTTP transport
- **Clear failure behavior** when an endpoint is missing in a target OpenProject version
- **Tested** with unit tests, integration tests, CI, and smoke coverage

## Core capabilities

### Tools

#### Spec and discovery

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

Write tools remain visible even when the target OpenProject version does not expose the matching endpoint. In those cases, the server fails clearly instead of pretending support exists.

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

## Compatibility

This repository is aimed at:

- **OpenProject API v3**
- **self-hosted or on-prem OpenProject**
- **older OpenProject deployments**
- **MCP clients that support stdio**
- optional **Streamable HTTP / HTTP MCP** setups on loopback

It is especially useful when:

1. your OpenProject instance is older than the native MCP add-on era
2. you need broader control over auth and transport
3. you want a direct API-first MCP layer
4. you need an MCP server that degrades based on the loaded spec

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

## How spec loading works

The server loads the OpenProject OpenAPI spec in this order:

1. `OPENPROJECT_OPENAPI_FILE`
2. `OPENPROJECT_OPENAPI_URL`
3. discovery from the configured instance:
   - `/api/v3/spec.json`
   - `/api/v3/spec.yml`

On load it:

1. parses JSON or YAML
2. dereferences the document
3. builds a searchable operation and schema catalog
4. writes cache artifacts under `OPENPROJECT_SPEC_CACHE_DIR`

To refresh the cache manually:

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

The HTTP transport binds to loopback by default.

## Connect from MCP clients

### Generic stdio config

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

### Claude Desktop / Cursor / Cline / Windsurf

Most desktop MCP clients can use the same stdio shape. Build first:

```bash
npm run build
```

Then point your MCP client to:

- command: `node`
- args: `["/absolute/path/to/openproject-mcp-server/dist/index.js"]`
- env:
  - `OPENPROJECT_BASE_URL=https://openproject.example.com`
  - `OPENPROJECT_API_TOKEN=opapi-CHANGE_ME`
  - `OPENPROJECT_AUTH_MODE=bearer`

### HTTP client target

```text
http://127.0.0.1:3000/mcp
```

## Example use cases for AI agents

This server is useful when you want an LLM or coding agent to:

- review project health from OpenProject queries
- triage work packages into next actions
- inspect statuses, priorities, categories, versions, and memberships
- create or update work packages when write mode is intentionally enabled
- use generic OpenAPI-backed invocation for endpoints not covered by ergonomic helpers

## Security model

- `.env` is ignored
- write operations are disabled by default
- tokens are read only from environment variables
- logs redact obvious token patterns and auth headers
- examples use `https://openproject.example.com`
- no local hostnames or private instance details are committed

Read [SECURITY.md](./SECURITY.md) for more detail.

## Development

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run smoke
```

## FAQ

### Does this work with self-hosted OpenProject?

Yes. That is one of the primary targets for this repository.

### Does this require OpenProject's native MCP add-on?

No. This server talks directly to **OpenProject API v3**.

### Does this work with older OpenProject versions?

Yes, as long as the target installation exposes the relevant **API v3** endpoints and spec.

### Can I use this with Claude Desktop or Cursor?

Yes. It is built as a standard MCP server and works well with stdio-based MCP clients.

### Are writes enabled by default?

No. Writes are blocked unless `OPENPROJECT_WRITE_ENABLED=true`.

### What if my OpenProject version is missing an endpoint?

The server degrades based on the loaded spec and fails clearly when a requested operation is unsupported.

## Limitations

- This project targets **API v3**, not the newer native OpenProject MCP add-on.
- Endpoint names and capabilities vary between OpenProject versions.
- Behavior depends on what the target installation exposes in its API and spec.
- Request-body convenience builders for ergonomic write tools are intentionally conservative.

For advanced cases, use `invoke_api_operation` with a fully specified body.

## Contributing

Contributions that improve:

- compatibility across OpenProject versions
- docs and onboarding for MCP clients
- searchability and discoverability
- safer write flows
- spec coverage and test coverage

are especially welcome.

See [CONTRIBUTING.md](./CONTRIBUTING.md).

## License

MIT

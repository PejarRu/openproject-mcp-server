# Contributing

Thanks for contributing.

## Development flow

1. Install dependencies with `npm install`
2. Copy `.env.example` if you want to run against a live OpenProject instance
3. Run:
   - `npm run lint`
   - `npm run typecheck`
   - `npm test`
   - `npm run build`
   - `npm run smoke`

## Guidelines

- Keep the project safe for a **public repository**
- Never commit secrets, private hostnames, or local `.env` files
- Prefer spec-driven behavior over hard-coding endpoint knowledge
- Preserve the default **write-disabled** safety model
- Add or update tests when changing client behavior, spec parsing, or MCP surface

## Pull requests

Please include:

- a clear problem statement
- notes on compatibility impact
- tests for new behavior
- documentation updates when the MCP surface changes

# Security Policy

## Supported versions

This project currently supports the latest published release on the default branch.

## Secret handling

- Never commit `.env` or any token-bearing file
- Configure authentication through environment variables only
- Treat OpenProject API tokens as credentials and rotate them if exposed
- The server redacts common token patterns and authorization headers in logs, but you should still avoid logging secrets in downstream tooling

## Secure deployment notes

- Keep `OPENPROJECT_WRITE_ENABLED=false` unless you explicitly need writes
- Prefer loopback-only HTTP binding (`HOST=127.0.0.1`) for local MCP servers
- Use least-privilege API tokens
- Review which OpenProject permissions the token has before enabling writes

## Reporting a vulnerability

If you discover a security issue, please open a private security advisory or contact the maintainers with:

- affected version
- reproduction details
- impact summary
- any suggested mitigation

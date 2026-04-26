# MCP Switchyard

MCP Switchyard is a Docker-hostable gateway for brokering traffic to upstream MCP servers while keeping the control plane separate from the public MCP and OAuth surface.

## What is different

- The manager application runs on one port and owns the admin UI and registry API.
- The MCP gateway and OAuth endpoints run on a different port, which makes Fastly or any other edge layer easier to route and isolate.
- Upstream MCP servers are registered once and shared between both services through a file-backed registry.

## Services

- Manager app: `http://localhost:3000`
- MCP and OAuth service: `http://localhost:4100`

## Local development

1. Copy `.env.example` to `.env`.
2. Install dependencies with `npm install`.
3. Start all apps with `npm run dev`.

The Vite development UI runs on `http://localhost:5173` and talks to the manager API on port `3000`.

## Docker

```bash
cp .env.example .env
docker compose up --build
```

## Fastly routing model

The sample VCL in `deploy/fastly/main.vcl` assumes two Fastly hostnames:

- `manager.example.com` routes to the manager application on port `3000`
- `mcp.example.com` routes to the MCP and OAuth service on port `4100`

That keeps your public MCP surface, OAuth callbacks, and control plane traffic isolated while still sharing one origin host if you want to deploy both containers to the same machine.

## Registry schema

Each registered upstream can contain:

- `id`
- `name`
- `description`
- `transportUrl`
- `oauth.authorizeUrl`
- `oauth.tokenUrl`
- `oauth.clientId`
- `oauth.clientSecret`
- `oauth.scopes`
- `headers`

## Notes

- This scaffold stores registry and token data in JSON files under `data/` to keep the initial deployment simple.
- The OAuth flow is intentionally pragmatic: it supports a gateway-managed authorization code exchange and stores resulting tokens for proxy use.
- For production, move secrets and tokens to a managed store.
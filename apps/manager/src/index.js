import express from 'express';
import cors from 'cors';
import path from 'node:path';
import {
  buildGatewayUrls,
  getRuntimeConfig,
  readRegistry,
  readTokenStore,
  sanitizeServer,
  writeRegistry
} from '@mcp-switchyard/shared';

const config = getRuntimeConfig();
const app = express();

app.set('trust proxy', true);
app.use(cors());
app.use(express.json());

function validateServerPayload(payload) {
  if (!payload || typeof payload !== 'object') {
    return 'Payload must be an object.';
  }

  if (!payload.id || !/^[a-z0-9-]+$/.test(payload.id)) {
    return 'The server id must contain only lowercase letters, numbers, and dashes.';
  }

  if (!payload.name || typeof payload.name !== 'string') {
    return 'The server name is required.';
  }

  if (!payload.transportUrl || typeof payload.transportUrl !== 'string') {
    return 'The upstream MCP transport URL is required.';
  }

  return null;
}

async function loadRegistry() {
  return readRegistry(config.registryFile);
}

async function loadTokenStore() {
  return readTokenStore(config.tokenStoreFile);
}

app.get('/api/health', async (_request, response) => {
  const registry = await loadRegistry();

  response.json({
    ok: true,
    service: 'manager',
    servers: registry.servers.length,
    ports: {
      manager: config.managerPort,
      mcp: config.mcpPort
    }
  });
});

app.get('/api/config', (_request, response) => {
  response.json({
    ok: true,
    config: {
      managerPublicBaseUrl: config.managerPublicBaseUrl,
      mcpPublicBaseUrl: config.mcpPublicBaseUrl,
      fastlyServiceName: config.fastlyServiceName,
      fastlyManagerHost: config.fastlyManagerHost,
      fastlyMcpHost: config.fastlyMcpHost
    }
  });
});

app.get('/api/servers', async (_request, response) => {
  const registry = await loadRegistry();
  const tokenStore = await loadTokenStore();

  response.json({
    ok: true,
    servers: registry.servers.map((server) => ({
      ...server,
      gateway: buildGatewayUrls(server.id, config),
      connected: Boolean(tokenStore.tokens[server.id]?.accessToken)
    }))
  });
});

app.post('/api/servers', async (request, response) => {
  const error = validateServerPayload(request.body);

  if (error) {
    response.status(400).json({ ok: false, error });
    return;
  }

  const registry = await loadRegistry();

  if (registry.servers.some((server) => server.id === request.body.id)) {
    response.status(409).json({ ok: false, error: 'A server with this id already exists.' });
    return;
  }

  registry.servers.push(sanitizeServer(request.body));
  await writeRegistry(config.registryFile, registry);

  response.status(201).json({ ok: true });
});

app.put('/api/servers/:id', async (request, response) => {
  const error = validateServerPayload({ ...request.body, id: request.params.id });

  if (error) {
    response.status(400).json({ ok: false, error });
    return;
  }

  const registry = await loadRegistry();
  const index = registry.servers.findIndex((server) => server.id === request.params.id);

  if (index === -1) {
    response.status(404).json({ ok: false, error: 'Server not found.' });
    return;
  }

  registry.servers[index] = sanitizeServer({ ...request.body, id: request.params.id });
  await writeRegistry(config.registryFile, registry);

  response.json({ ok: true });
});

app.delete('/api/servers/:id', async (request, response) => {
  const registry = await loadRegistry();
  const nextServers = registry.servers.filter((server) => server.id !== request.params.id);

  if (nextServers.length === registry.servers.length) {
    response.status(404).json({ ok: false, error: 'Server not found.' });
    return;
  }

  registry.servers = nextServers;
  await writeRegistry(config.registryFile, registry);

  response.json({ ok: true });
});

app.get('/api/tokens', async (_request, response) => {
  const tokenStore = await loadTokenStore();

  response.json({
    ok: true,
    tokens: Object.entries(tokenStore.tokens).map(([serverId, token]) => ({
      serverId,
      hasAccessToken: Boolean(token.accessToken),
      expiresAt: token.expiresAt || null,
      scope: token.scope || ''
    }))
  });
});

const staticDir = process.env.STATIC_DIR;

if (staticDir) {
  app.use(express.static(staticDir));
  app.get('*', (request, response, next) => {
    if (request.path.startsWith('/api/')) {
      next();
      return;
    }

    response.sendFile(path.resolve(staticDir, 'index.html'));
  });
} else {
  app.get('/', (_request, response) => {
    response.json({
      ok: true,
      message: 'Manager app running. Start the Vite UI during development or build the web app for production.',
      uiDevUrl: 'http://localhost:5173'
    });
  });
}

app.listen(config.managerPort, () => {
  console.log(`Manager app listening on port ${config.managerPort}`);
  console.log(`Registry file: ${config.registryFile}`);
  console.log(`Static dir: ${staticDir || 'not configured'}`);
});
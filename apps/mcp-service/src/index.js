import express from 'express';
import cors from 'cors';
import {
  buildGatewayUrls,
  getRuntimeConfig,
  readRegistry,
  readTokenStore,
  writeTokenStore
} from '@mcp-switchyard/shared';

const config = getRuntimeConfig();
const app = express();

app.set('trust proxy', true);
app.use(cors());
app.use(express.json());

async function getRegistryServer(serverId) {
  const registry = await readRegistry(config.registryFile);
  return registry.servers.find((server) => server.id === serverId) || null;
}

async function getServerToken(serverId) {
  const tokenStore = await readTokenStore(config.tokenStoreFile);
  return tokenStore.tokens[serverId] || null;
}

async function saveServerToken(serverId, tokenResponse) {
  const tokenStore = await readTokenStore(config.tokenStoreFile);

  tokenStore.tokens[serverId] = {
    accessToken: tokenResponse.access_token,
    refreshToken: tokenResponse.refresh_token || '',
    tokenType: tokenResponse.token_type || 'Bearer',
    scope: tokenResponse.scope || '',
    expiresAt: tokenResponse.expires_in
      ? new Date(Date.now() + Number(tokenResponse.expires_in) * 1000).toISOString()
      : null
  };

  await writeTokenStore(config.tokenStoreFile, tokenStore);
}

function withServerHeaders(server, token) {
  const headers = {
    'content-type': 'application/json',
    ...server.headers
  };

  if (token?.accessToken) {
    headers.authorization = `${token.tokenType || 'Bearer'} ${token.accessToken}`;
  }

  return headers;
}

async function exchangeCodeForToken(server, code, redirectUri) {
  if (!server.oauth?.tokenUrl || !server.oauth?.clientId || !server.oauth?.clientSecret) {
    throw new Error('OAuth token exchange is not fully configured for this server.');
  }

  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
    client_id: server.oauth.clientId,
    client_secret: server.oauth.clientSecret
  });

  const upstreamResponse = await fetch(server.oauth.tokenUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      accept: 'application/json'
    },
    body
  });

  if (!upstreamResponse.ok) {
    const errorText = await upstreamResponse.text();
    throw new Error(`Upstream token exchange failed: ${upstreamResponse.status} ${errorText}`);
  }

  return upstreamResponse.json();
}

app.get('/health', async (_request, response) => {
  const registry = await readRegistry(config.registryFile);

  response.json({
    ok: true,
    service: 'mcp-service',
    servers: registry.servers.length,
    publicBaseUrl: config.mcpPublicBaseUrl
  });
});

app.get('/.well-known/mcp-gateway', async (_request, response) => {
  const registry = await readRegistry(config.registryFile);

  response.json({
    name: 'MCP Switchyard',
    service: config.fastlyServiceName,
    manager: config.managerPublicBaseUrl,
    endpoints: registry.servers.map((server) => ({
      id: server.id,
      ...buildGatewayUrls(server.id, config)
    }))
  });
});

app.get('/.well-known/oauth-authorization-server', (_request, response) => {
  response.json({
    issuer: config.mcpPublicBaseUrl,
    authorization_endpoint: `${config.mcpPublicBaseUrl}/oauth/:serverId/authorize`,
    token_endpoint: `${config.mcpPublicBaseUrl}/oauth/:serverId/token`,
    response_types_supported: ['code'],
    token_endpoint_auth_methods_supported: ['client_secret_post']
  });
});

app.get('/oauth/:serverId/status', async (request, response) => {
  const token = await getServerToken(request.params.serverId);

  response.json({
    ok: true,
    connected: Boolean(token?.accessToken),
    expiresAt: token?.expiresAt || null,
    scope: token?.scope || ''
  });
});

app.get('/oauth/:serverId/authorize', async (request, response) => {
  const server = await getRegistryServer(request.params.serverId);

  if (!server) {
    response.status(404).send('Unknown server');
    return;
  }

  if (!server.oauth?.authorizeUrl || !server.oauth?.clientId) {
    response.status(400).send('OAuth authorize URL is not configured for this server');
    return;
  }

  const redirectUri = `${config.mcpPublicBaseUrl}/oauth/${server.id}/callback`;
  const url = new URL(server.oauth.authorizeUrl);

  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', server.oauth.clientId);
  url.searchParams.set('redirect_uri', redirectUri);

  if (server.oauth.scopes?.length) {
    url.searchParams.set('scope', server.oauth.scopes.join(' '));
  }

  if (request.query.state) {
    url.searchParams.set('state', String(request.query.state));
  }

  response.redirect(url.toString());
});

app.get('/oauth/:serverId/callback', async (request, response) => {
  const server = await getRegistryServer(request.params.serverId);

  if (!server) {
    response.status(404).send('Unknown server');
    return;
  }

  try {
    const redirectUri = `${config.mcpPublicBaseUrl}/oauth/${server.id}/callback`;
    const tokenResponse = await exchangeCodeForToken(server, String(request.query.code || ''), redirectUri);

    await saveServerToken(server.id, tokenResponse);

    const redirectUrl = new URL(config.managerPublicBaseUrl);
    redirectUrl.searchParams.set('connected', server.id);
    response.redirect(redirectUrl.toString());
  } catch (error) {
    response.status(500).json({ ok: false, error: error.message });
  }
});

app.post('/oauth/:serverId/token', async (request, response) => {
  const server = await getRegistryServer(request.params.serverId);

  if (!server) {
    response.status(404).json({ ok: false, error: 'Unknown server' });
    return;
  }

  try {
    const redirectUri = request.body.redirectUri || `${config.mcpPublicBaseUrl}/oauth/${server.id}/callback`;
    const tokenResponse = await exchangeCodeForToken(server, request.body.code, redirectUri);

    await saveServerToken(server.id, tokenResponse);
    response.json({ ok: true, tokenType: tokenResponse.token_type || 'Bearer' });
  } catch (error) {
    response.status(500).json({ ok: false, error: error.message });
  }
});

app.post('/mcp/:serverId', async (request, response) => {
  const server = await getRegistryServer(request.params.serverId);

  if (!server) {
    response.status(404).json({ ok: false, error: 'Unknown server' });
    return;
  }

  try {
    const token = await getServerToken(server.id);
    const upstreamResponse = await fetch(server.transportUrl, {
      method: 'POST',
      headers: withServerHeaders(server, token),
      body: JSON.stringify(request.body)
    });

    const text = await upstreamResponse.text();
    response.status(upstreamResponse.status);

    for (const [name, value] of upstreamResponse.headers.entries()) {
      if (name.toLowerCase() === 'content-length') {
        continue;
      }

      response.setHeader(name, value);
    }

    response.send(text);
  } catch (error) {
    response.status(502).json({ ok: false, error: error.message });
  }
});

app.listen(config.mcpPort, () => {
  console.log(`MCP service listening on port ${config.mcpPort}`);
  console.log(`Public MCP base URL: ${config.mcpPublicBaseUrl}`);
});
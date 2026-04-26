import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const defaultRegistry = { servers: [] };
const defaultTokens = { tokens: {} };
const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

async function ensureJsonFile(filePath, initialValue) {
  const directory = path.dirname(filePath);

  await mkdir(directory, { recursive: true });

  try {
    const raw = await readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }

    await writeFile(filePath, `${JSON.stringify(initialValue, null, 2)}\n`, 'utf8');
    return structuredClone(initialValue);
  }
}

export async function readRegistry(filePath) {
  return ensureJsonFile(filePath, defaultRegistry);
}

export async function writeRegistry(filePath, registry) {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(registry, null, 2)}\n`, 'utf8');
}

export async function readTokenStore(filePath) {
  return ensureJsonFile(filePath, defaultTokens);
}

export async function writeTokenStore(filePath, tokenStore) {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(tokenStore, null, 2)}\n`, 'utf8');
}

export function getRuntimeConfig() {
  return {
    managerPort: Number(process.env.MANAGER_PORT || 3000),
    mcpPort: Number(process.env.MCP_PORT || 4100),
    managerPublicBaseUrl: process.env.MANAGER_PUBLIC_BASE_URL || `http://localhost:${process.env.MANAGER_PORT || 3000}`,
    mcpPublicBaseUrl: process.env.MCP_PUBLIC_BASE_URL || `http://localhost:${process.env.MCP_PORT || 4100}`,
    fastlyServiceName: process.env.FASTLY_SERVICE_NAME || 'mcp-switchyard',
    fastlyManagerHost: process.env.FASTLY_MANAGER_HOST || 'manager.example.com',
    fastlyMcpHost: process.env.FASTLY_MCP_HOST || 'mcp.example.com',
    registryFile: process.env.REGISTRY_FILE || path.resolve(packageRoot, 'data/servers.json'),
    tokenStoreFile: process.env.TOKEN_STORE_FILE || path.resolve(packageRoot, 'data/tokens.json')
  };
}

export function buildGatewayUrls(serverId, config = getRuntimeConfig()) {
  return {
    mcpUrl: `${config.mcpPublicBaseUrl}/mcp/${serverId}`,
    authorizeUrl: `${config.mcpPublicBaseUrl}/oauth/${serverId}/authorize`,
    tokenUrl: `${config.mcpPublicBaseUrl}/oauth/${serverId}/token`,
    callbackUrl: `${config.mcpPublicBaseUrl}/oauth/${serverId}/callback`,
    statusUrl: `${config.mcpPublicBaseUrl}/oauth/${serverId}/status`
  };
}

export function sanitizeServer(server) {
  const headers = Object.entries(server.headers || {}).reduce((result, [key, value]) => {
    if (key && value) {
      result[key] = value;
    }

    return result;
  }, {});

  return {
    id: server.id,
    name: server.name,
    description: server.description || '',
    transportUrl: server.transportUrl,
    headers,
    oauth: server.oauth
      ? {
          authorizeUrl: server.oauth.authorizeUrl || '',
          tokenUrl: server.oauth.tokenUrl || '',
          clientId: server.oauth.clientId || '',
          clientSecret: server.oauth.clientSecret || '',
          scopes: Array.isArray(server.oauth.scopes)
            ? server.oauth.scopes.filter(Boolean)
            : String(server.oauth.scopes || '')
                .split(/\s+/)
                .filter(Boolean)
        }
      : null
  };
}
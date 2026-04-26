import { useEffect, useState } from 'react';

const emptyForm = {
  id: '',
  name: '',
  description: '',
  transportUrl: '',
  authorizeUrl: '',
  tokenUrl: '',
  clientId: '',
  clientSecret: '',
  scopes: '',
  headerName: '',
  headerValue: ''
};

function buildPayload(form) {
  return {
    id: form.id.trim(),
    name: form.name.trim(),
    description: form.description.trim(),
    transportUrl: form.transportUrl.trim(),
    headers: form.headerName && form.headerValue ? { [form.headerName]: form.headerValue } : {},
    oauth:
      form.authorizeUrl || form.tokenUrl || form.clientId || form.clientSecret || form.scopes
        ? {
            authorizeUrl: form.authorizeUrl.trim(),
            tokenUrl: form.tokenUrl.trim(),
            clientId: form.clientId.trim(),
            clientSecret: form.clientSecret.trim(),
            scopes: form.scopes.trim()
          }
        : null
  };
}

function StatCard({ label, value, accent }) {
  return (
    <div className="rounded-[28px] border border-black/5 bg-panel p-5 shadow-panel">
      <div className="text-xs font-semibold uppercase tracking-[0.24em] text-black/45">{label}</div>
      <div className={`mt-3 text-3xl font-extrabold ${accent}`}>{value}</div>
    </div>
  );
}

export default function App() {
  const [config, setConfig] = useState(null);
  const [servers, setServers] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [status, setStatus] = useState('');

  async function load() {
    const [configResponse, serversResponse] = await Promise.all([
      fetch('/api/config').then((response) => response.json()),
      fetch('/api/servers').then((response) => response.json())
    ]);

    setConfig(configResponse.config);
    setServers(serversResponse.servers || []);
  }

  useEffect(() => {
    load().catch((error) => setStatus(error.message));
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const connected = params.get('connected');

    if (connected) {
      setStatus(`${connected} connected successfully.`);
      params.delete('connected');
      const nextUrl = `${window.location.pathname}${params.toString() ? `?${params}` : ''}`;
      window.history.replaceState({}, '', nextUrl);
    }
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();

    const response = await fetch('/api/servers', {
      method: 'POST',
      headers: {
        'content-type': 'application/json'
      },
      body: JSON.stringify(buildPayload(form))
    });

    const result = await response.json();

    if (!response.ok) {
      setStatus(result.error || 'Failed to save server');
      return;
    }

    setForm(emptyForm);
    setStatus('Server saved.');
    await load();
  }

  async function removeServer(serverId) {
    const response = await fetch(`/api/servers/${serverId}`, { method: 'DELETE' });
    const result = await response.json();

    if (!response.ok) {
      setStatus(result.error || 'Failed to remove server');
      return;
    }

    setStatus('Server removed.');
    await load();
  }

  return (
    <div className="min-h-screen text-ink">
      <div className="grid-fade absolute inset-0 pointer-events-none opacity-40" />

      <main className="relative mx-auto flex min-h-screen max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:flex-row lg:px-8">
        <aside className="w-full max-w-full shrink-0 rounded-[32px] border border-black/5 bg-[#151515] p-6 text-white shadow-panel lg:w-[320px] animate-rise">
          <div className="inline-flex items-center rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-white/70">
            MCP Switchyard
          </div>

          <h1 className="mt-5 text-3xl font-extrabold leading-tight">Separate the control plane from the public MCP surface.</h1>
          <p className="mt-4 text-sm leading-6 text-white/68">
            Run the manager on one port, expose your MCP and OAuth endpoints on another, and keep Fastly routing clean.
          </p>

          <div className="mt-8 space-y-3 rounded-[28px] border border-white/10 bg-white/5 p-4">
            <div className="text-xs uppercase tracking-[0.24em] text-white/45">Public routing</div>
            <div className="rounded-2xl bg-black/20 p-3">
              <div className="text-xs text-white/45">Manager hostname</div>
              <div className="mt-1 text-sm font-semibold">{config?.fastlyManagerHost || 'manager.example.com'}</div>
            </div>
            <div className="rounded-2xl bg-black/20 p-3">
              <div className="text-xs text-white/45">MCP hostname</div>
              <div className="mt-1 text-sm font-semibold">{config?.fastlyMcpHost || 'mcp.example.com'}</div>
            </div>
          </div>

          <div className="mt-8 rounded-[28px] bg-leaf px-5 py-4 text-sm font-medium text-white">
            Production build serves this UI from the manager app while the MCP gateway remains isolated on its own port.
          </div>
        </aside>

        <section className="flex-1 space-y-6 animate-rise [animation-delay:120ms]">
          <div className="grid gap-4 md:grid-cols-3">
            <StatCard label="Registered Servers" value={servers.length} accent="text-ink" />
            <StatCard label="Connected Servers" value={servers.filter((server) => server.connected).length} accent="text-leaf" />
            <StatCard label="Gateway Port Split" value={`${config ? '2' : '...'} ports`} accent="text-ink" />
          </div>

          <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
            <div className="rounded-[32px] border border-black/5 bg-panel p-6 shadow-panel">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-[0.24em] text-black/45">Gateway manager</div>
                  <h2 className="mt-2 text-2xl font-extrabold">Upstream registry</h2>
                </div>
                <div className="rounded-full bg-mint px-4 py-2 text-xs font-bold uppercase tracking-[0.2em] text-leaf">Fastly ready</div>
              </div>

              <div className="mt-6 space-y-4">
                {servers.length === 0 ? (
                  <div className="rounded-[28px] border border-dashed border-black/10 bg-white/70 p-6 text-sm text-black/60">
                    No upstream servers are registered yet.
                  </div>
                ) : (
                  servers.map((server) => (
                    <article key={server.id} className="rounded-[28px] border border-black/5 bg-white/80 p-5">
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                        <div>
                          <div className="flex items-center gap-3">
                            <h3 className="text-lg font-bold">{server.name}</h3>
                            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${server.connected ? 'bg-mint text-leaf' : 'bg-black/5 text-black/55'}`}>
                              {server.connected ? 'Connected' : 'Awaiting OAuth'}
                            </span>
                          </div>
                          <p className="mt-2 text-sm text-black/62">{server.description || 'No description provided.'}</p>
                        </div>

                        <button
                          type="button"
                          onClick={() => removeServer(server.id)}
                          className="rounded-full border border-black/10 px-4 py-2 text-sm font-semibold text-black/70 transition hover:border-black/20 hover:bg-black/5"
                        >
                          Remove
                        </button>
                      </div>

                      <dl className="mt-5 grid gap-3 text-sm md:grid-cols-2">
                        <div className="rounded-2xl bg-canvas p-4">
                          <dt className="text-xs uppercase tracking-[0.18em] text-black/45">Upstream transport</dt>
                          <dd className="mt-1 break-all font-medium">{server.transportUrl}</dd>
                        </div>
                        <div className="rounded-2xl bg-canvas p-4">
                          <dt className="text-xs uppercase tracking-[0.18em] text-black/45">Gateway MCP endpoint</dt>
                          <dd className="mt-1 break-all font-medium">{server.gateway.mcpUrl}</dd>
                        </div>
                      </dl>

                      <div className="mt-4 flex flex-wrap gap-3 text-sm">
                        {server.oauth?.authorizeUrl ? (
                          <a
                            className="rounded-full bg-[#151515] px-4 py-2 font-semibold text-white transition hover:bg-black"
                            href={server.gateway.authorizeUrl}
                          >
                            Connect OAuth
                          </a>
                        ) : null}
                        <a className="rounded-full border border-black/10 px-4 py-2 font-semibold text-black/70" href={server.gateway.mcpUrl}>
                          Open MCP route
                        </a>
                      </div>
                    </article>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-[32px] border border-black/5 bg-panel p-6 shadow-panel">
              <div className="text-xs font-semibold uppercase tracking-[0.24em] text-black/45">New upstream</div>
              <h2 className="mt-2 text-2xl font-extrabold">Register a server</h2>

              <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
                {[
                  ['id', 'Server id', 'acme-docs'],
                  ['name', 'Display name', 'Acme Docs'],
                  ['description', 'Description', 'Knowledge server with OAuth'],
                  ['transportUrl', 'MCP transport URL', 'https://upstream.example.com/mcp'],
                  ['authorizeUrl', 'OAuth authorize URL', 'https://upstream.example.com/oauth/authorize'],
                  ['tokenUrl', 'OAuth token URL', 'https://upstream.example.com/oauth/token'],
                  ['clientId', 'OAuth client id', 'fastly-edge-client'],
                  ['clientSecret', 'OAuth client secret', '••••••••'],
                  ['scopes', 'OAuth scopes', 'read write'],
                  ['headerName', 'Static header name', 'x-api-key'],
                  ['headerValue', 'Static header value', 'secret']
                ].map(([key, label, placeholder]) => (
                  <label key={key} className="block">
                    <span className="mb-2 block text-sm font-semibold text-black/70">{label}</span>
                    <input
                      className="w-full rounded-2xl border border-black/10 bg-white px-4 py-3 text-sm outline-none transition focus:border-leaf"
                      name={key}
                      placeholder={placeholder}
                      type="text"
                      value={form[key]}
                      onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))}
                    />
                  </label>
                ))}

                <button className="w-full rounded-2xl bg-[#151515] px-5 py-3 text-sm font-bold text-white transition hover:bg-black" type="submit">
                  Save server
                </button>
              </form>

              <div className="mt-4 rounded-2xl bg-canvas p-4 text-sm text-black/62">
                {status || 'Manager API status will appear here.'}
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
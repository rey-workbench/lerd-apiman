<p align="center">
  <img src="docs/logo.svg" alt="API Man" width="84" height="84">
</p>

<h1 align="center">API Man (<code>apiman</code>)</h1>

Lightweight, zero-dependency REST, GraphQL, WebSocket & gRPC API client plugin for [Lerd](https://lerd.sh), with recursive folder trees, environments, history, cURL, Bruno `.bru`, Postman v2.1 / Documenter URL import & export, and GitHub sync.

## Install

```sh
lerd plugin install https://github.com/rey-workbench/lerd-apiman
```

Requires **Node.js** on the host (and optional `grpcurl` in `PATH` for gRPC calls).

## Surfaces Added to Lerd

- **Dashboard Page**: `API Man` workspace with resizable split-panes, multi-tab requests, nested collection folder trees, environment manager, response inspector, and code snippet generator (`cURL`, `Fetch`, `Laravel Http`).
- **Site Tab**: `API` tab per site (pre-fills `https://<site-domain>/api` and filters site collections/history).
- **Overview Card**: Compact summary of collections, requests, active environment, and latest execution status.
- **CLI Commands**: `lerd apiman:send`, `lerd apiman:import`, `lerd apiman:github`.
- **MCP Tools**: `apiman_list`, `apiman_send`, `apiman_import`.
- **API Routes**: `list`, `export` (GET) and loopback-only `send`, `save`, `delete`, `import`, `github`, `env`, `prefs` (POST).

## Storage, Permissions & Network

- **Reads / Writes**: Only reads/writes JSON state (`collections.json`, `environments.json`, `history.json`, `prefs.json`) inside Lerd's plugin data directory (`LERD_PLUGIN_DATA`), or a local file path explicitly passed to `lerd apiman:send` / `lerd apiman:import`.
- **Network**: Sends HTTP/WS/gRPC requests only when explicitly triggered by the user, fetches Postman collection JSON when importing a URL, and calls `api.github.com` only on explicit GitHub pull/push (using user-supplied token, `GITHUB_TOKEN`, or `gh auth token`).

## Tests

```sh
node test/run.js
```

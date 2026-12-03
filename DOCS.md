# API Man (`apiman`)

Full-featured, zero-dependency local API IDE plugin for **Lerd** — supporting 8 protocols, 15 authentication schemes, Vault & Secret providers, adaptive Light/Dark VS Code syntax highlighting, Intro.js-style guided validation, folder/ZIP/URL auto-detect import, bulk/load runner, local mock server, and 12 Lerd MCP tools.

![API Man Light & Dark Showcase](docs/images/01-hero.png)

## Features

- **8 Protocols**: `HTTP/REST`, `GraphQL` (query + variables), `WebSocket` (`ws://`/`wss://`), `gRPC` (`grpcurl`), `SSE` (Server-Sent Events), `JSON-RPC 2.0`, `MQTT`, and `Socket.IO`.
- **15 Authentication Schemes**: `No Auth`, `Inherit from Collection`, `Bearer` (custom prefix), `Basic`, `API Key` (header/query), `OAuth 2.0` (+ Fetch Token), `Digest` (MD5/SHA-256 challenge-retry), `AWS SigV4` (S3/MinIO/RustFS/R2), `Azure Storage SharedKey`, `GCP Service Account` (RS256 JWT → OAuth2), `JWT Auto-Sign` (HS256/RS256/ES256), `OAuth 1.0a`, `Hawk`, `Akamai EdgeGrid`, and `CSRF Cookie → Header` (Sanctum/generic).
- **URL Variable Highlighting & IntelliSense**: Color-coded parameters (`{{env}}` green, `{{$dynamic}}` purple, `{{unresolved}}` red, `:param`/`{param}` amber, `?query` blue) with `{{` / `Ctrl+Space` autocomplete for ENV, Dynamic, and Vault variables.
- **Vault & Secret Providers** (usable in URL, Headers, Auth, Body, Params, and mTLS PEM/Key):
  - `{{$env.VAR}}` — OS / Lerd `env_provider` (Infisical, Doppler, 1Password, Vault tmpfs)
  - `{{$file./path/to/secret}}` — Local secret files (Podman/Docker/K8s/Vault Agent)
  - `{{$vault.secret/path#field}}` — HashiCorp Vault (`VAULT_ADDR` + `VAULT_TOKEN`)
  - `{{$op.Vault/Item/field}}` — 1Password CLI
  - `{{$aws_sm.secretId#field}}` — AWS Secrets Manager CLI
  - Built-ins: `{{$uuid}}`, `{{$timestamp}}`, `{{$isoTimestamp}}`, `{{$randomInt}}`, `{{$randomEmail}}`, `{{$randomString}}`.
- **Body, Uploads & mTLS**: `None`, `JSON` (live validation + Prettify), `Form`, `Multipart` (drag & drop, click upload, or local path fallback), `Binary`, `XML`, `Raw`, plus flexible mTLS `.pem`/`.key` (paste inline, drag & drop, local path, URL, or Vault ref) and Skip TLS auto-ON for local `*.test` certs.
- **Guided Error Spotlight**: Intro.js-style field highlight & callout popover that auto-switches tabs and points directly to missing or invalid fields (URL, JSON, Auth, Multipart/Binary, Modals, TLS/Timeout).
- **Response Inspector & 25 VS Code Snippets**: Pretty/Raw JSON, JSONPath filter, inline search, Headers/Cookies tables, Security Header audit, Response Diff, HTML sandboxed preview, Image/PDF preview, TTFB/DNS/TLS timings, and offline Highlight.js snippets (adaptive Light+/Dark+) across 25 targets (cURL, HTTPie, Wget, PowerShell, Fetch, Axios, Deno, Bun, Laravel Http, Guzzle, PHP cURL, Go, Rust, Python requests/httpx, Dart http/dio, Ruby, Java, Kotlin, C#, Swift, Elixir, C, Zig).
- **Auto-Detect Import, Export & GitHub Sync**: Default `Auto-Detect` across folders (Bruno `bruno.json` + `.bru`), `.zip` archives, GitHub `/blob/` URLs, Postman v2.1 & Documenter URLs, OpenAPI 3.0 / Swagger 2.0 (JSON or base URL auto-discover), Insomnia, Thunder Client, Hoppscotch, HAR, cURL, and `.env` files. Export to Postman, OpenAPI, Markdown Docs, `.bru`, or cURL.
- **Collection Runner, Mock Server & Lerd Connect**: Bulk/concurrent load testing (`p50`/`p95`/`p99`/`rps` + assertions + variable extraction), local mock server (`lerd apiman:mock`), Cookie Jar + full workspace backup/restore, and 1-click **Connect Local** Lerd site/service discovery.

## CLI Commands (10 Commands)

```sh
lerd apiman:send https://httpbin.org/get --out response.json
lerd apiman:send ./request.bru
lerd apiman:list
lerd apiman:import ./bruno-collection-dir
lerd apiman:import ./collection.zip
lerd apiman:import https://github.com/owner/repo/blob/main/api.postman_collection.json
lerd apiman:export "Billing & Auth API" openapi --out openapi.json
lerd apiman:run "Billing & Auth API" --iterations 5 --concurrency 2
lerd apiman:mock "Billing & Auth API" 4010
lerd apiman:env list
lerd apiman:cookies list
lerd apiman:github pull owner/repo apiman.json main
lerd apiman:backup export backup.json
```

## Lerd MCP Tools (12 Tools)

Each tool in `plugin.yaml` routes to its explicit `bin/mcp/<tool>.js` entrypoint (`bin/cli.js` also retains `LERD_MCP_TOOL` fallback).

- `apiman_list` — List collections, environments, history & preferences.
- `apiman_send` — Execute any of the 8 protocols with Env, Vault secrets, 15 auth schemes, Cookie Jar, mTLS & assertions.
- `apiman_import` — Auto-detect or explicit import (JSON, URL, file, folder, `.zip`, cURL, `.bru`, `.env`).
- `apiman_save` / `apiman_delete` — Manage collections, nested folders, requests & history.
- `apiman_export` — Export to Postman, OpenAPI, Markdown, `.bru`, or cURL.
- `apiman_run` — Run collection/folder with assertions & load-test metrics (`p50`/`p95`/`p99`/`rps`).
- `apiman_env` / `apiman_cookies` / `apiman_github` / `apiman_lerd` / `apiman_backup` — Environments, Cookie Jar, GitHub sync, Lerd discovery & workspace backup/restore.

## Screenshots

![Auth, Vault & Uploads](docs/images/02-auth-uploads.png)
![Guided Spotlight & mTLS](docs/images/03-spotlight-mtls.png)
![Auto-Detect Import & Load Runner](docs/images/04-import-runner.png)

### Detailed Views
| Workspace (Dark) | Workspace (Light) |
|---|---|
| ![Workspace Dark](docs/images/05-workspace-dark.png) | ![Workspace Light](docs/images/06-workspace-light.png) |

| Auth & Vault | Multipart / Binary Upload |
|---|---|
| ![Auth & Vault](docs/images/07-auth-vault.png) | ![Body Upload](docs/images/08-body-upload.png) |

| Settings & mTLS PEM/Key | Guided Error Spotlight |
|---|---|
| ![Settings mTLS](docs/images/09-settings-mtls.png) | ![Spotlight Guide](docs/images/10-spotlight-guide.png) |

| Auto-Detect Import (Folder / ZIP / URL) | Collection Load Runner |
|---|---|
| ![Import Modal](docs/images/11-import-modal.png) | ![Runner Modal](docs/images/12-runner-modal.png) |

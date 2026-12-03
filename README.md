<p align="center">
  <img src="docs/logo.svg" alt="API Man" width="84" height="84">
</p>

<h1 align="center">API Man (<code>apiman</code>)</h1>

<p align="center">
  Zero-dependency local API IDE plugin for <a href="https://lerd.sh">Lerd</a> — 8 protocols, 15 auth schemes, Vault secrets, adaptive Light/Dark VS Code snippets, Intro.js-style error spotlight, Folder/ZIP/GitHub auto-import, load runner, local mock server &amp; 12 MCP tools.
</p>

<p align="center">
  <img src="docs/images/01-hero.png" alt="API Man Light and Dark Showcase">
</p>

## Install

```sh
lerd plugin install https://github.com/rey-workbench/lerd-apiman
```

Requires **Node.js** on the host (and optional `grpcurl` in `PATH` for gRPC calls).

## Screenshots

![Auth, Vault & Uploads](docs/images/02-auth-uploads.png)
![Guided Spotlight & mTLS](docs/images/03-spotlight-mtls.png)
![Auto-Detect Import & Load Runner](docs/images/04-import-runner.png)

<details>
<summary><strong>More screenshots</strong></summary>

- **Workspace (Dark)**
  ![Workspace Dark](docs/images/05-workspace-dark.png)
- **Workspace (Light)**
  ![Workspace Light](docs/images/06-workspace-light.png)
- **Auth & Vault**
  ![Auth & Vault](docs/images/07-auth-vault.png)
- **Multipart / Binary Upload**
  ![Body Upload](docs/images/08-body-upload.png)
- **Settings & mTLS PEM/Key**
  ![Settings mTLS](docs/images/09-settings-mtls.png)
- **Guided Error Spotlight**
  ![Spotlight Guide](docs/images/10-spotlight-guide.png)
- **Auto-Detect Import (Folder / ZIP / URL)**
  ![Import Modal](docs/images/11-import-modal.png)
- **Collection Load Runner**
  ![Runner Modal](docs/images/12-runner-modal.png)

</details>

## Surfaces Added to Lerd

- **Dashboard Page (`API Man`)**: Resizable split-pane IDE, multi-tab requests, nested folder trees, color-coded URL variables + `{{` IntelliSense autocomplete, 15 auth schemes, Vault/Secret interpolation (`{{$vault.*}}`, `{{$env.*}}`, `{{$file.*}}`, `{{$op.*}}`, `{{$aws_sm.*}}`), drag-and-drop uploads & inline/file/URL mTLS PEM/Key, Intro.js-style error spotlight, Connect Local Lerd picker, Collection Load Runner, Cookie Jar & Backup modal, response inspector (JSONPath, diff, security audit, HTML/Image/PDF preview), and offline Highlight.js 25-language VS Code snippets.
- **Site Tab (`API`)**: Pre-fills `https://<site-domain>/api` and scopes collections/history to the active site.
- **Overview Card**: Compact summary of collections, requests, active environment, and latest execution status.
- **CLI Commands (10)**: `lerd apiman:send` (`--out`), `lerd apiman:list`, `lerd apiman:import`, `lerd apiman:export` (`--out`), `lerd apiman:run`, `lerd apiman:mock`, `lerd apiman:env`, `lerd apiman:cookies`, `lerd apiman:github`, `lerd apiman:backup`.
- **MCP Tools (12)** (explicit `bin/mcp/<tool>.js` entrypoints): `apiman_list`, `apiman_send` (`saveExampleName`), `apiman_import`, `apiman_save` (`example`), `apiman_delete` (`example`), `apiman_export`, `apiman_run`, `apiman_env`, `apiman_cookies`, `apiman_github`, `apiman_lerd`, `apiman_backup`.
- **API Routes** (all `loopback_only: true`): `list`, `export`, `lerd` (GET) and `send`, `save`, `delete`, `import`, `github`, `env`, `prefs`, `auth`, `cookies`, `runner`, `backup` (POST).

## Storage, Permissions & Network

- **Reads / Writes**: Reads/writes JSON state (`collections.json`, `environments.json`, `history.json`, `cookies.json`, `prefs.json`) inside `LERD_PLUGIN_DATA`, plus explicit user-supplied local paths for folder/ZIP/file import, multipart/binary uploads, mTLS certs, or `{{$file.*}}` secrets typed by the user into their own local environments (never resolved from imported content; `LERD_*` env vars and `/proc/*` are blocked). CLI `send --out` and `export --out` write only when invoked directly by the user in the terminal. Queries `LERD_API_URL` (`/api/sites`, `/api/services`) only on **Connect Local**.
- **Network**: Executes outbound requests, OAuth2/GCP token exchanges, Vault HTTP lookups, OpenAPI discovery, import URL fetches (including GitHub `/blob/` → raw), or GitHub API sync only when explicitly triggered by the user.

## Tests

```sh
node scripts/ci-static.js
node test/run.js
```

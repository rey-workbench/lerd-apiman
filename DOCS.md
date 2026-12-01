# API Man

Full-featured REST, GraphQL, WebSocket & gRPC API client for Lerd with adjustable split-pane workspace, environments, history, cURL, Bruno `.bru`, Postman Collection v2.1 / Documenter URL import/export, and GitHub sync.

## Features

- **Protocols**: REST / HTTP, GraphQL (query + variables), WebSocket (`ws://` / `wss://`), and gRPC (`grpcurl`).
- **Request Builder**: Multi-tab requests, bidirectional URL query params, Auth (`Bearer`, `Basic`, `API Key`), enable/disable headers, Body modes (`None`, `JSON` with validation & prettifier, `Form`, `Raw`), per-request timeout, redirect control, and TLS skip-verify for local `*.test` certificates.
- **Response Inspector**: Syntax-highlighted Pretty/Raw JSON, inline search with match counts, Headers & Cookies tables with click-to-copy, Code Snippets (`cURL`, `Fetch`, `Laravel Http`), download & Lerd viewer integration.
- **Environments & History**: Reusable `{{variable}}` environments (plus built-ins `{{site}}`, `{{domain}}`, `{{base_url}}`) and automatic 50-entry request history for 1-click replay.
- **Flexible Window**: Draggable sidebar & request/response splitters, adjustable window height grip, Side-by-Side / Stacked split, Left / Right sidebar dock, Compact / Comfortable density, font size & word-wrap presets, plus keyboard shortcuts (`Ctrl+Enter`, `Ctrl+S`, `Ctrl+K`, `Ctrl+B`, `Ctrl+\`, `Esc`).
- **Import / Export / GitHub**: Postman v2.1 JSON, Documenter URLs, Bruno `.bru`, cURL commands, and GitHub pull/push.

## CLI

```sh
lerd apiman:send https://httpbin.org/get
lerd apiman:send ./request.bru
lerd apiman:import ./collection.postman_collection.json
lerd apiman:import https://documenter.getpostman.com/view/12345/abcde
lerd apiman:import "curl -X POST https://httpbin.org/post -d '{\"ok\":true}'"
lerd apiman:github pull owner/repo apiman.json main
lerd apiman:github push owner/repo apiman.json main
```

## Dashboard

- **API Man** rail page: Full multi-tab IDE workspace.
- **API** site tab: Pre-fills `https://<site-domain>/api` and filters collections/history for the active site.
- **API Man** overview card: Compact summary of collections, requests, active environment, and latest request status.

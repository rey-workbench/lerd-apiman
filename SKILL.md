---
name: apiman
description: Full-featured API client MCP tools for REST, GraphQL, WebSocket, gRPC, SSE, JSON-RPC, MQTT & Socket.IO with environments, Vault secrets, cookies, assertions, load runner, importers, exporters, Lerd discovery & GitHub sync.
---

Use the `apiman_*` MCP tools:
- `apiman_list`: List saved collections, environments, history, and preferences (optional `site`).
- `apiman_send`: Execute requests across `http`, `graphql`, `ws`, `grpc`, `sse`, `jsonrpc`, `mqtt`, `socketio`. Supports all 15 auth schemes, Cookie Jar, mTLS PEM/key, assertions, `saveTo` (write response body to file), `saveExampleName` (attach response example to saved request), and variable interpolation (`{{var}}`, `{{$uuid}}`, `{{$env.VAR}}`, `{{$file./path}}`, `{{$vault.path#field}}`, `{{$op.vault/item/field}}`, `{{$aws_sm.id#field}}`).
- `apiman_import`: Auto-detect (`format: "auto"`) or explicitly import Postman, OpenAPI, Insomnia, Thunder, Hoppscotch, HAR, Bruno (`.bru`, folder path, `.zip`), cURL, `.env`, or GitHub/Documenter URLs.
- `apiman_save` / `apiman_delete`: Create/update/duplicate/delete collections, nested folders, requests, saved response examples (`mode: "example"` / `target: "example"`), or clear history.
- `apiman_export`: Export collection/request to `postman`, `openapi`, `markdown`, `bru`, or `curl`.
- `apiman_run`: Bulk/load-test a collection with assertions (`iterations`, `concurrency`, `delayMs`, returning `p50`/`p95`/`p99`/`rps`).
- `apiman_env` / `apiman_cookies` / `apiman_github` / `apiman_lerd` / `apiman_backup`: Manage environments, Cookie Jar, GitHub sync, local Lerd site/service discovery, and full workspace backup/restore.

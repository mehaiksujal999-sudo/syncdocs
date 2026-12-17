# REST and socket contracts

[OpenAPI 3.1 JSON](openapi.json) describes 42 operations on 32 paths, including required fields, success schemas and the common error shape. Run `npm run api:spec` with a local .env to regenerate it. The route helper reads the same Zod schemas used at runtime. The specification does not encode every refinement, such as the bcrypt byte limit or binary anchor decoding.

Visit [Swagger UI](http://localhost:5173/api/docs/) during development. Use the proxy on port 5173 for both the UI and Swagger. Start by calling POST /auth/login with your account. The browser retains cookies. If Swagger asks for X-SyncDocs, enter 1. Refresh the session with POST /auth/refresh. Documentation endpoints are disabled in production.

### Example in PowerShell

Use a seeded local environment. The paths below are relative to the browser-facing origin. PowerShell keeps both cookies in a session variable.

```powershell
$origin = "http://localhost:5173"
$headers = @{ Origin = $origin; "X-SyncDocs" = "1" }
$login = @{ email = "owner@syncdocs.test"; password = "WriteTogether!42" } | ConvertTo-Json
Invoke-RestMethod -Uri "$origin/api/v1/auth/login" -Method Post -Headers $headers -ContentType "application/json" -Body $login -SessionVariable jar
$doc = Invoke-RestMethod -Uri "$origin/api/v1/documents" -Method Post -Headers $headers -ContentType "application/json" -Body '{"title":"Workshop"}' -WebSession $jar
$doc.data
Invoke-RestMethod -Uri "$origin/api/v1/documents?view=all&sort=title&page=1" -WebSession $jar
```

### Conventions

The optional X-SyncDocs-User header binds requests to the account the current tab expects. The server returns 409 and an X-Account-Changed response header on mismatch. The base is `/api/v1`. The outer response is `{"data":…}` or `{"error":{"message":"…"}}`. Creation typically returns 201, other successes return 200. Bad input returns 400, expired sessions 401, insufficient permission or failed CSRF checks 403, unavailable resources 404, duplicate or stale changes 409, excessive body size 413 and request throttling 429. Readiness failures return 503. Unhandled internal failures use generic 500 responses. Path IDs are UUIDs.

| Resource | Details |
|---|---|
| /auth | Register, login, refresh, logout, me, profile and change-password. Name changes use PATCH. Password changes revoke all sessions. |
| /documents | GET accepts view all, recent, shared, starred or trash, q for title, sort updatedAt, createdAt or title and one-based page. Returns items and more with up to 18 results. Recent always orders by lastOpenedAt. |
| /documents/{id} | GET metadata, PATCH title, DELETE to trash. POST /open records a visit. POST /duplicate creates a private copy of content. POST /restore recovers from trash. DELETE /permanent requires a trashed document. POST or DELETE /favorite changes the caller’s star. |
| /documents/{id}/members | Owners list collaborators. PATCH or DELETE the user ID subpath. POST /documents/{id}/invitations with email and role returns a token once. GET the same path to list unexpired pending links. DELETE the invitation ID subpath to cancel one. POST /invitations/accept with that token as the target account. |
| /documents/{id}/comments | GET a page of threads with nested replies. POST content, generation, quote and two Base64 Yjs positions. PATCH or DELETE /comments/{id} or /replies/{id}. POST /comments/{id}/replies, /resolve or /reopen. The sidebar polls every three seconds while open and active. |
| /documents/{id}/versions | GET pages or POST a versionName. GET /{versionId} for snapshot bytes in Base64. POST /{versionId}/restore requires `{"expectedGeneration":1}` with the actual current metadata generation. A stale request returns 409. |
| /documents/{id}/activity | GET activity. Activity, comments and versions take page and return arrays of up to 30. |
| /health and /ready | Process liveness and database schema readiness. The separate internal socket HTTP listener also has /health. |

### Collaboration

POST `/documents/{id}/ticket` with the generation and grant from metadata. Use its short-lived token as the Hocuspocus provider auth value. Connect via `/collab` on the same origin. The provider name is `UUID.generation`. Reconnect obtains a new ticket. Hocuspocus carries sync and awareness frames. The binary state never travels in the ordinary document list or metadata response. No custom WebSocket message protocol is needed.

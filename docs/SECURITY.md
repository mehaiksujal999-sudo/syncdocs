# Security model and limits

## Trust decisions

| Boundary | Controls | Remaining risk |
|---|---|---|
| Registration and login | Zod normalization, 10-character minimum for new passwords, 72-byte bcrypt limit, cost 12, generic login error, auth rate limit | Email ownership is unverified. Invitation acceptance requires both the matching account and a private link. Add verification for an open public service. |
| Session | Access JWT restricted to HS256, issuer and API audience for 15 minutes. Refresh credential has 256 random bits, a stored SHA-256 digest, rotation and a fixed 30-day expiry. Server checks revocation. | Web Locks serialize cross-tab refresh on supporting browsers. Fallback browsers may require a fresh login. HTTPS is mandatory for production. |
| Browser | Host-only HttpOnly cookies scoped to /api and /api/v1/auth, Strict SameSite, Secure in production. All unsafe methods require exact Origin and X-SyncDocs. Cross-origin access is disabled. | XSS can still perform authenticated actions. Avoid third-party scripts. Follow the same-origin deployment design. |
| REST | Strict UUID parsing, Zod request schemas, response filtering, Prisma parameterization, membership predicates, 64 KiB JSON, Helmet and generic errors | The in-process limits of 360 API requests and 25 credential requests per minute per IP need shared storage when scaling. Configure trusted proxy hops precisely. |
| Socket | Origin and path checks, 45-second audience-specific token scoped to session, document, grant and generation, role on admission, locked write checks and periodic read revalidation. 2 MiB max frame, binary only, 160 messages per second per socket, 300 client cap and pre-auth bounds. | These are safety limits, not measured capacity. Large offline deltas can exceed the frame limit. Grouping updates and strong admission quotas merit further work. |
| Rendering | React escapes user text. Tiptap link filtering, DOMPurify export cleanup and a script-blocking export CSP limit active content. Production edge CSP restricts scripts and connections. | Authorized writers can submit arbitrary Yjs structures. Add document-size quotas, schema validation and isolated processing before accepting untrusted large-scale use. |
| Disk | The database stores full document state, history and quoted comments. Browser stores are isolated by user ID, document ID, generation and grant. | Neither end-to-end encryption nor device-wide cache erasure is provided. A person with local browser storage access may read cached content. Use separate OS profiles on shared computers. |

## Revocation and operational safety

Logout matches the active access JWT or the current refresh hash and revokes the matching session and closes its sockets. Changing a password revokes all sessions. Membership changes rotate the grant and close affected sockets. Applications revalidate metadata after reconnect and on a short interval. Revocation can prevent future server access. It cannot erase exports, screenshots, or a previously delivered offline replica. Logging out clears application state and isolates IndexedDB by account. Clear site storage on shared devices after confirming synchronization.

Invitation secrets are random and stored as hashes. Links use the fragment to avoid sending tokens in normal HTTP request URLs. Share through a private channel. Acceptance is single-use and expires after 48 hours. Creating a new link invalidates pending links for that email. Owners can cancel a pending invitation. Trash invalidates outstanding links. Display names can collide. Use account identifiers for access decisions.

Production rejects reserved demo signups and a database containing the three local demo addresses. Seed checks NODE_ENV, explicit opt-in and a local database host. Never reuse the local volume, copy development credentials into a live database or store .env in Git. Store secrets on the host with restricted permissions and rotate on disclosure. Expired sessions, invitations, history, trash and backups require an explicit retention policy in real use.

For release review, run the tests, dependency audit, a fresh deployment check and a backup recovery rehearsal. Protect logs and never record request bodies, signed tickets or document binary content. The built-in production HTTP events log method, route template, status and duration. Review library failure logs in your hosting environment before connecting a third-party log sink. This project has not undergone an independent security assessment.

References for further reading include [OWASP WebSocket security](https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html), [CSRF prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html) and [Hocuspocus hooks](https://tiptap.dev/docs/hocuspocus/server/hooks).

The single server closes matching peers on role and session changes. It checks active session, membership and generation during each new journal write. Other incoming frames trigger a full recheck on admission and after a five-second interval. Administrative changes made directly in SQL bypass the live eviction path. Use the application for revocation. The WebSocket write validator checks binary applicability, without a complete semantic Tiptap schema audit.

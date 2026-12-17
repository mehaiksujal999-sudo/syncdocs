# Deploy one host with HTTPS

The supported design uses a Linux server you control, Docker Engine with Compose v2, persistent disk, a real domain pointed to that host and inbound TCP 80 and 443. Keep SSH restricted. Caddy serves the compiled Vite files, handles TLS, and reverse proxies Express and WebSocket upgrades. The Node image contains two persistent listeners. Use a single backend replica. An ephemeral function is unsuitable for this design.

Local validation covered the compiled app through Caddy over HTTPS and WSS with a temporary local certificate. The Docker engine, a public certificate, domain and external hosting remain to be tested. No external deployment has been made.

## 1. Prepare a release

Run the checks in [TESTING.md](TESTING.md). Use a clean repository clone on the server. Keep development data and secrets off this host. Check `docker version` and `docker compose version`. From the repository root, create a fresh configuration on the host with Node 24 or a temporary Node container.

```sh
umask 077
docker run --rm --user "$(id -u):$(id -g)" -v "$PWD:/app" -w /app node:24-bookworm-slim node scripts/setup.mjs
chmod 600 .env
```

The setup generates unique secrets but starts with **development** settings. Before launching anything, edit .env. Replace docs.example.org with your domain and keep the generated database password and JWT secret. Use a different Compose project name or a clean host for production.

```dotenv
NODE_ENV=production
ALLOW_DEMO_SEED=false
APP_ORIGIN=https://docs.example.org
SITE_ADDRESS=docs.example.org
HTTP_BIND=0.0.0.0:80
HTTPS_BIND=0.0.0.0:443
TRUST_PROXY=1
```

Keep both hostnames identical. Omit the trailing slash from APP_ORIGIN. Set VITE_GITHUB_URL to the published HTTPS repository URL if desired. Browser variables enter the public bundle. Rebuild to change them.

## Upgrade an existing installation first

1. Stop the original app and take a verified, restorable backup of its database. Keep the same Compose project name and volume. A fresh project name will start with empty data.
2. Keep the original .env. With Node 24, run `npm run setup:upgrade` to add a random POSTGRES_ADMIN_PASSWORD only if that key is absent. A fresh Docker volume uses it for the bootstrap role. It has no effect on an initialized cluster. Preserve your JWT_SECRET, POSTGRES_USER, POSTGRES_PASSWORD and POSTGRES_DB. Never rerun initialization scripts against a populated volume.
3. The original Compose application used a PostgreSQL superuser. Old development volumes continue to work with a warning. Production startup with that login is rejected. For an existing production volume, provision a new ordinary database owner on a replacement cluster and restore a backup there with ownership reassigned. Have the database administrator verify object ownership, the migrations table and the application role. Rehearse the change on a separate copy. Set the new app credentials in .env and keep the old cluster available for rollback.
4. The second migration adds DocumentUpdate and a dirty flag. The native deployment command is `npm run db:migrate`. Compose performs this at startup. Never run the original and updated backend together. The API now requires expectedGeneration to restore a version. Publish both clients and server together and reload open browser tabs.
5. If you need a rollback after new writes, drain the journal and verify a recoverable backup before changing binaries. The original code cannot read pending DocumentUpdate rows.

## 2. Database, backend and proxy

```sh
docker compose config --quiet
docker compose build
docker compose up -d db
docker compose ps
docker compose up -d backend web
docker compose logs --tail 60 backend web
docker compose ps
```

The default database is PostgreSQL 17 on a named volume. Compose assembles the container URL from POSTGRES_USER, POSTGRES_PASSWORD and POSTGRES_DB and connects to db on port 5432. Use simple identifiers and a URL-safe generated password. Native DATABASE_URL is ignored by this Compose backend. On new volumes, the bootstrap superuser is postgres. The bundled docker/init-app.sh creates POSTGRES_USER as an ordinary database owner using a different password. Do not use postgres for POSTGRES_USER. The backend receives the application URL and never receives POSTGRES_ADMIN_PASSWORD. The pre-migration role check rejects elevated roles in production. The runtime still owns database objects. For stronger isolation, split DDL and DML permissions across migration and runtime roles.

The backend waits for PostgreSQL, runs `npm run db:migrate` and starts the compiled server. Its health check tests both listeners. Caddy waits for backend readiness and mounts data and config volumes. It proxies /api to port 4000 and /collab to 1234 over the private network. Keep those ports and 5432 private. Caddy needs persistent certificate storage. Its internal health check loads the static index from a loopback-only HTTP listener on 8080. Verify the actual site separately.

To use managed PostgreSQL, change the backend DATABASE_URL line in Compose to `DATABASE_URL: ${DATABASE_URL:?required}`, remove the backend dependency on db, and omit the db service. Supply a TLS-enabled URL and any CA settings required by your provider. Use a direct connection for migrations where pooling precludes DDL or locks. Run migrations as a release task if credentials differ from runtime. Check connection limits and backups. This variation has not been exercised here.

## 3. Authentication and transport

Clients derive the scheme and host from the page URL. Both REST and WebSockets use the same origin. Sessions rely on path-scoped Secure, HttpOnly, SameSite=Strict cookies, a custom header and an exact Origin check. Caddy preserves the browser Origin during upgrade. A separate static domain with direct API calls will fail these checks. If moving static assets to another host, put a proxy in front so the public browser origin stays consistent. Revisit cookie, proxy-hop and CSRF rules before any cross-site design. Keep Caddy directly internet-facing with one trusted hop in the supplied configuration.

## 4. Verify and maintain

```sh
curl -fsS https://docs.example.org/api/v1/ready
curl -fsS https://docs.example.org/api/v1/health
docker compose exec backend npm run db:migrate
```

Expect a true ok field and no pending migrations. Confirm that /api/docs/ returns 404. Register two new accounts with separate browser profiles. Create a private document, invite the second account, redeem its link and edit concurrently. Confirm a 101 upgrade in DevTools, Secure cookies, reconnect convergence, viewer restrictions, sign-out and permission revocation. Test durability in staging with `docker compose restart backend` and a fresh browser profile.

Before updates, create an encrypted off-host backup. For example, on Linux use `docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > /secure/backup.dump` with a protected existing directory. Restore to a separate test database and verify documents before relying on it. Take special care with histories and personal data. Keep backups outside the repository. Rebuild and update with `docker compose up -d --build`. A release rollback needs compatible database state. Restore a validated backup when a destructive migration prevents running the previous release.

## Troubleshooting

- If TLS issuance fails, verify DNS including stale AAAA records, firewall, certificate volume permissions and port ownership.
- For 502, inspect backend startup and migrations. For 403, compare the actual Origin and APP_ORIGIN. For a missing 101, verify /collab, host, upgrade forwarding and WebSocket-capable upstream timeouts.
- For database failures, inspect role, host name and existing volume credentials. A development seed in the production database intentionally blocks startup. Use a fresh production database.
- The server stops accepting work and attempts a flush on SIGTERM. Give it at least the supplied 25 seconds. A forced kill can lose uncommitted or unsent work. Journal replay covers updates committed to the current generation.

See [Caddy reverse proxy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy), [automatic HTTPS](https://caddyserver.com/docs/automatic-https), [Compose startup order](https://docs.docker.com/compose/how-tos/startup-order/) and [Prisma CLI](https://www.prisma.io/docs/orm/v6/reference/prisma-cli-reference).

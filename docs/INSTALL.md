# Windows and VS Code setup

Choose one method. Docker runs the server and database inside containers. Manual development runs them on Windows and is easier for stepping through TypeScript.

## Open the correct folder

1. Install [VS Code](https://code.visualstudio.com/), [Git for Windows](https://git-scm.com/download/win) and [Node.js 24 LTS](https://nodejs.org/en/download). Select the latest 24.x release, at least 24.14. Use the Windows x64 installer on an Intel or AMD PC, and keep the option to add to PATH. npm comes with Node. Restart VS Code after installing.
2. Right-click the ZIP in File Explorer, choose **Extract All**, and open the extracted folder. In VS Code choose **File → Open Folder** and select the one containing `package.json`, `apps`, `packages` and `docker-compose.yml` together. Windows can create a second nested folder with the same name.
3. Choose **Terminal → New Terminal**. Use PowerShell. Check the following before installing anything.

```powershell
Get-Location
Get-ChildItem -Force
Test-Path .\package.json
node --version
npm.cmd --version
git --version
```

The path test must print True. If it prints False, use `Get-ChildItem -Recurse -Filter package.json | Select-Object -First 5 FullName` before installing packages. Change to the matching directory with `Set-Location "C:\path with spaces\syncdocs"`. No Python environment is involved.

## Existing installations

Preserve .env, back up the database and stop the old application before upgrading. For existing Compose installations run `npm.cmd run setup:upgrade` once to append the new bootstrap password. It will not change your original database password or JWT secret. Existing database volumes retain their roles. Read [the deployment guide](DEPLOYMENT.md) before migrating a production volume. For native mode reinstall with `npm.cmd ci` and run `npm.cmd run db:generate` and `npm.cmd run db:migrate`. Deploy the API and frontend together.

## Method A · Docker Compose

1. Install [Docker Desktop](https://docs.docker.com/desktop/setup/install/windows-install/) and enable its Linux containers and WSL 2 backend. Follow its prompts if virtualization or WSL updates are needed. Open Docker Desktop and wait until the engine is running.
2. Generate local configuration once. This script uses Node built-ins, so host npm dependencies and a separate PostgreSQL installation are unnecessary.

```powershell
docker version
docker compose version
npm.cmd run setup
docker compose config --quiet
docker compose up --build -d
docker compose ps
```

Wait for db, backend and web to be healthy. The backend runs committed migrations before opening REST and collaboration listeners. Both listeners run in the same container. The proxy exposes a single browser address. The first build downloads base images and packages.

3. For local examples, seed after startup.

```powershell
docker compose exec backend npm run db:seed
```

4. Visit [SyncDocs](http://localhost:5173) and [Swagger](http://localhost:5173/api/docs/). Use [DEMO.md](DEMO.md). Health lives at [ready](http://localhost:5173/api/v1/ready). Type the same host used in APP_ORIGIN. The API and database ports are internal.
5. View logs using `docker compose logs --tail 80 backend`. Stop with `docker compose down`. Existing documents stay in the named volume. Restart using `docker compose up -d`. Rebuild after code or frontend environment changes. Do not remove the volume unless you intend to erase its contents.

## Method B · Native PostgreSQL

1. Install [PostgreSQL 17 for Windows](https://www.postgresql.org/download/windows/). Keep the server, pgAdmin and command-line tools. Use 5432 unless another database already owns it. Record the administrator password chosen for postgres.
2. Inside the verified project root run `npm.cmd run setup` once. It creates `.env` with a generated password, database connection and JWT secret. An EEXIST message means the file is already present. Keep it and check its contents. Never paste real secrets in a screenshot or commit them.
3. Open **SQL Shell (psql)** from the Start menu. Accept localhost, database postgres, your port and user postgres. Type the administrator password even if the prompt does not show characters. At the SQL prompt enter these commands one at a time. For both password prompts, paste only the generated POSTGRES_PASSWORD value from `.env`. This creates the limited application role and its own database.

```sql
CREATE ROLE syncdocs LOGIN;
\password syncdocs
CREATE DATABASE syncdocs OWNER syncdocs;
\q
```

If using an existing PostgreSQL role and database instead, set DATABASE_URL to match. The pattern is `postgresql://USER:PASSWORD@localhost:5432/DATABASE`. URL-encode special characters in the password segment. A generated hexadecimal password avoids that step. For a nonstandard PostgreSQL port change the number in the URL.

4. In the VS Code terminal run these from the same folder, waiting for each command to succeed.

```powershell
npm.cmd ci
npm.cmd run db:generate
npm.cmd run db:migrate
npm.cmd run db:seed
npm.cmd run dev
```

The first command installs the lockfile, the next creates the typed database client, the third applies SQL, and the fourth adds optional examples. Omit the seed if you want an empty workspace. Keep the last process running. Stop both servers with Ctrl+C. Run `npm.cmd run dev` again to resume. Frontend edits reload automatically. Restart after server edits.

5. Open [the app](http://localhost:5173), [development API docs](http://localhost:5173/api/docs/) and [readiness](http://localhost:5173/api/v1/ready). Native REST listens on 4000 and collaboration on 1234. Vite proxies both. Use the frontend URL for Swagger mutations. The raw Swagger JSON is at [the specification endpoint](http://localhost:5173/api/openapi.json).
6. See [TESTING.md](TESTING.md) for test commands. Use a local disposable database. Stop the dev process before a clean reinstall or migration. You can open additional terminals with the plus button in the terminal panel.

## Troubleshooting

| Symptom | Actions |
|---|---|
| package.json missing or ENOENT | Check `Get-Location` and `Test-Path .\package.json`. Open the inner project folder. |
| npm.ps1 cannot be loaded | Use `npm.cmd` and `npx.cmd` or select Command Prompt in VS Code. No machine-wide execution policy change is required. |
| Unsupported engine or syntax | Run `where.exe node` and `node --version`. Use a single current 24.x install. Reopen VS Code. |
| npm network or integrity error | Check internet access, `npm.cmd config get registry` and `npm.cmd cache verify`. Retry `npm.cmd ci`. Keep the lockfile. Close running servers first if Windows locks a native binary. |
| Environment validation or secret length error | Check `Get-ChildItem -Force .env*`. Ensure your file is named .env and has real values. The setup command refuses to overwrite it. |
| P1001 or connection refused | Check Services for PostgreSQL and `Test-NetConnection localhost -Port 5432`. Native mode uses localhost. Compose uses db internally and does not expose the database. |
| P1000 or permission errors | Check database username, password, owner and URL escaping. Changing POSTGRES_PASSWORD after initial volume creation does not update the database role. |
| P3009 or failed migration | Read the SQL error, run `npx.cmd prisma migrate status --schema packages/database/prisma/schema.prisma`, back up and repair the failed migration before following Prisma’s resolve guidance. Never reset a database containing wanted work. |
| CORS, 403 or expired cookie | Use the exact APP_ORIGIN including port and scheme with no trailing slash. Use localhost consistently, or change APP_ORIGIN and reopen. Restart after changing .env. |
| Editor stays Connecting | Verify login and /api/v1/ready. In browser DevTools → Network → WS look for /collab and a 101 upgrade. Check WS_PORT, the backend logs and reverse proxy support. HTTPS requires WSS. |
| Address already in use | Run `Get-NetTCPConnection -LocalPort 5173,4000,1234,5432 -ErrorAction SilentlyContinue`. Stop your other app in its own terminal. For native mode change APP_ORIGIN, API_PORT or WS_PORT. For Compose change both APP_ORIGIN and HTTP_BIND. |
| Docker daemon unavailable | Start Docker Desktop, check `docker version` shows a Server and use Linux containers. Use native mode if Docker is unavailable. |
| Cannot see edits across two tabs | Use independent profiles and the same shared document. Check both grants and the generation under Collaboration Insights. |

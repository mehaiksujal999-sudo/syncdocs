# Publish your own copy

These steps are for you to run when ready. Nothing has been pushed on your behalf.

## Prepare

Sign in to [GitHub](https://github.com/new). Create a repository named syncdocs with your preferred visibility. Leave README, .gitignore and license initialization unchecked because they already exist in the project. Choose private first if you want time to review.

Open the extracted project root in VS Code. Make sure `Test-Path .\package.json` prints True. Use your account name for the owner variable below. The suggested username is from your earlier project and can be edited.

```powershell
$owner = "mehaiksujal999-sudo"
git init -b main
git add .
git status --short
git check-ignore .env
git diff --cached --stat
git diff --cached --check
```

If a local .env exists, git check-ignore should print .env. Review the staged list. Include .env.example and package-lock.json. Exclude .env, node_modules, dist, test-results, keys and database contents. Only continue when the staged list is correct. If Git reports an unknown author, set your own identity for this repository.

```powershell
git config user.name "Sujal Mehaik"
git config user.email "YOUR_VERIFIED_GITHUB_EMAIL"
```

Replace the email with your verified address or your GitHub-provided no-reply address. Then publish.

```powershell
git commit -m "Build SyncDocs collaborative editor with offline sync and version recovery"
git remote add origin "https://github.com/$owner/syncdocs.git"
git remote -v
git push -u origin main
```

Follow Git Credential Manager’s sign-in prompt. If origin already exists, inspect `git remote -v` before deciding whether to use it. If the remote has existing commits, reconcile the histories before pushing. Avoid force pushing over other work.

## After publishing

Open the repository and inspect the README screenshots, Mermaid diagrams and Actions tab. The workflow includes a Compose startup and development seed check. Review the first workflow result before advertising it. Set VITE_GITHUB_URL in your local or deployment environment and rebuild. GitHub hosts source code. The running editor requires a persistent server, WebSockets and PostgreSQL. See [DEPLOYMENT.md](DEPLOYMENT.md).

A suitable repository description is “A collaborative Tiptap editor with Yjs, WebSockets, offline synchronization, role-based sharing and version recovery.” Useful topics include react, typescript, postgresql, yjs, websocket, crdt, tiptap and playwright.

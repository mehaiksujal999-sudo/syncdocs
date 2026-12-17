# Contributing to SyncDocs

Follow [the local guide](docs/INSTALL.md). Use a dedicated development database and keep .env private.

1. Create a feature branch from main. Keep the change focused and explain the user-visible outcome.
2. Reproduce the issue with a test. For editor changes include two independent browser contexts where relevant.
3. Keep frontend permissions and server authorization consistent. Update route validators, generated OpenAPI JSON and examples together.
4. Add a new reviewed Prisma migration for schema changes. Preserve existing production migration history.
5. Run `npm run format`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e`, `npm run api:spec` and `npm run build`.
6. Explain any untested behavior in the pull request. Include anonymized screenshots for UI changes. Avoid checking in traces, credentials, real documents, database dumps and build outputs.

For suspected security issues, use the repository owner’s private reporting channel. Keep reproduction data synthetic.

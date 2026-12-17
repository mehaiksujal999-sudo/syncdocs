# SyncDocs interface review

17 December 2026 · Frontend revision of the audited repository

## What changed

| Area | What to look for | Implementation |
|---|---|---|
| Shared visual system | A folded paper mark, local Inter font, clear keyboard focus, consistent spacing, ink colors, light surfaces and charcoal dark mode | [Tokens and controls](../apps/web/src/styles/base.css), [shared components](../apps/web/src/ui.tsx) |
| First visit and access | An explicitly labeled document example, a password reveal control, inline validation and clear sign-in errors | [Public screens](../apps/web/src/pages.tsx) |
| Library | Three-column desktop grid, compact list, favorite shortcuts, search, owner and access details. Six original vector covers are chosen from the title, so filtering and sorting preserve the illustration. Renaming can change it. | [Dashboard](../apps/web/src/dashboard.tsx), [cover artwork](../apps/web/src/components/Cover.tsx) |
| Menus and dialogs | Buttons with keyboard navigation, focus return, field autofocus and a safe cancel action before destructive operations | [Action menu](../apps/web/src/components/ui/Flyout.tsx), [modal and confirmation](../apps/web/src/ui.tsx) |
| Document | Grouped formatting controls, color indicators, a link form, aligned tasks, responsive paper and distinct local and remote status | [Toolbar](../apps/web/src/editor/Toolbar.tsx), [canvas](../apps/web/src/editor/canvas.css) |
| Presence | Open the avatar group to see online writers. On small screens use More options → People online. Initials and cursor labels use darker shades of the server-assigned colors for contrast. | [Workspace](../apps/web/src/editor/Workspace.tsx), [label color](../apps/web/src/components/labelColor.ts) |
| Sharing | Separate controls for granting access, managing roles and copying the ordinary document link. The latter only works for existing collaborators. | [Sharing](../apps/web/src/editor/Panels.tsx) |
| Comments | Selection excerpt, author and reply grouping, inline highlights, message actions, resolve and reopen. The open panel highlights unresolved anchors on its current page. ProseMirror decorations stay local and are excluded from exports. | [Comment logic](../apps/web/src/editor/Comments.tsx) |
| History | Named checkpoints, an author and time timeline, labeled read-only preview and explicit confirmation before a generation change | [History and insights](../apps/web/src/editor/Panels.tsx) |
| Narrow screens | Collapsible navigation, touch-sized actions, swipe or page the formatting row, scroll a panel below the visible document in portrait, use a side panel on short landscape screens | [Panel layout](../apps/web/src/editor/panels.css), [dashboard layout](../apps/web/src/styles/dashboard.css) |

The audited REST, authorization, database, WebSocket and cache code is unchanged. This revision requires no new environment variables, migrations or npm packages. Existing installations of the audited revision can apply the frontend changes and rebuild. For the original pre-audit release follow the [upgrade steps](INSTALL.md).

## Keyboard guide

| Context | Keys | Result |
|---|---|---|
| Dashboard | Ctrl+K or Command+K | Focus search and select the current query |
| Dashboard outside an input | Alt+N | Open a new document dialog |
| Dashboard outside an input | ? | Show shortcuts |
| Document or editor action menu | Up, Down, Enter, Escape | Move between actions, activate or dismiss |
| Dialog | Tab, Shift+Tab, Escape | Move focus inside the dialog or close it |
| Editor | Tab to Skip formatting tools, then Enter | Move to the document |
| Document title | Enter or Escape | Commit a rename or revert the input |
| Document | Escape | Leave focus mode or close a panel |

## Captured screens

Playwright captured the built web app through a local Caddy HTTPS endpoint. Two independently authenticated Chromium contexts opened the same launch brief over WSS. The demo database was extended through the interface with a retrospective document, a checklist, a reply and named versions. Fresh seed data contains five documents. The landing page includes an illustrative preview. The workspace captures use the running services.

| Desktop | Phone |
|---|---|
| [Landing page](screenshots/landing.png) · [Sign in](screenshots/login.png) | [Document grid](screenshots/mobile-dashboard.png) |
| [Document grid](screenshots/dashboard.png) · [List in dark mode](screenshots/list.png) | [Editor](screenshots/mobile-editor.png) |
| [Editor and comments](screenshots/editor.png) · [Sharing](screenshots/sharing.png) | [Discussion](screenshots/mobile-comments.png) · [Sharing](screenshots/mobile-sharing.png) |
| [History](screenshots/versions.png) · [Dark history](screenshots/dark.png) · [Preview](screenshots/preview.png) · [Insights](screenshots/insights.png) | |

## What testing found

The first browser pass caught a menu closing before it dispatched an export or theme action. Moving dismissal to the click bubbling phase preserved the command. The reply field and submit button now have distinct accessible names. Tests also caught a browser document variable shadowed by a Yjs document during cursor rendering. A timing issue in a new test was corrected by waiting for the search field before sending its shortcut.

Screenshot review exposed a checkbox alignment error in the rich editor. The installed Tiptap task node uses a checked-state attribute in its live DOM. The styles now target that attribute. A regression assertion checks that a checkbox appears beside its line. Accessibility checks led to clearer names for the toolbar and preview, more legible avatar colors and a discrete change from visible to hidden for resting cursor labels.

See the [execution record](TEST_REPORT.md) for checks and limits. Automated checks cannot assess every authored color combination, assistive technology or phone keyboard.

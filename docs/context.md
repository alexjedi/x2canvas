# Context

The state of this repo as of 2026-11-16, for anyone (or any agent) picking the work up.

## What this is

`x2canvas` is a private copy of [Canvas](https://github.com/alexjedi/canvas), a small browser vector editor, with an optional server built on [X2](https://github.com/algox2/x2sdk). It is a personal tool and a sample that exercises the X2 TypeScript client; it is not a product, and it has no accounts and no access control.

- Public Canvas, static and local-only: `canvas.alexvoid.com`, repo `alexjedi/canvas`.
- This repo, with rooms on X2: `https://canvas.void.engineering`, repo `alexjedi/x2canvas`, branch `main`.
- It cannot be a GitHub fork, because a fork of a public repo cannot be private. Public Canvas is merged in by hand; the plan is to fold this work back once x2sdk is public (expected 2026-11-30).

## Rules that are easy to miss

- `CLAUDE.md` holds the working rules: ask about design decisions, plan first, performance first, no visual testing by the agent, no code comments, no attribution trailers.
- Commits and pushes are allowed in this repo. They are not allowed on public Canvas's `main`.
- Nothing in the x2sdk repo is to be changed from here.
- A build without `VITE_X2_GATEWAY` must contain no sync code. Every sync import sits behind that variable so the bundler drops it. Check `dist/` after touching an import: a static build is one JS file plus the lazy `demo` chunk.

## How it works

Everything is a stream under `/public/canvas/<room>/`, written and read by anonymous clients.

| Stream | Holds | Read |
| --- | --- | --- |
| `doc` | Document changes: `{v, c, n, set: SceneNode[], del: string[]}`, and named versions as the same record with `mark` | From position 0 on every load, then the tail |
| `cursors` | Presence, about 15 records a second per active person: pointer, selection, page, and nodes changed inside an open drag | Tail only |
| `assets` | Images in 32 KB chunks: a 2-byte header length, a JSON header `{id, i, n, w, h, t}`, then bytes | From position 0 |

- **Rooms.** A project is a room: the room id is the project id in the address, `/p/<id>`, and that address is the share link. Each project has its own IndexedDB database (`canvas-room-<id>`). The site root is the projects dashboard, kept in a local index (`canvas-index`) that is not synced: project names, folders and trash are per browser. The index starts with one project, which takes the id remembered from before projects existed (`localStorage` `canvas:room`) when there is one. Opening the address of a project that is not in the index adds it as "Shared project". Old `#<room>` links redirect to `/p/<room>`. Forking and opening a file create a new project. The host must serve `index.html` for `/p/*`.
- **Merging.** Last writer wins per node, in stream order. A tab does not apply its own records when they come back; it skips remote changes to nodes it has unsent or unacknowledged edits for.
- **Joining.** An empty `doc` stream is seeded from the tab's copy. A stream with records replaces the tab's copy. That is also how a wiped server recovers: the first returning tab re-seeds.
- **History.** The tab keeps every `doc` record in memory. Versions are computed from pauses (30 s idle, 5 min at most). Preview replays a prefix; restore publishes that state as a new record.
- **The SDK** is not a dependency. Vite aliases `x2sdk` to a local clone (`../x2sdk/ts`, or `X2SDK_TS`), and `src/sync/x2sdk.d.ts` declares only the calls used, because the SDK's source does not pass this repo's strict typecheck.

## Where things are

| Path | What |
| --- | --- |
| `src/doc/room.ts`, `src/route.ts`, `src/doc/idb.ts` | Room id from the project address, and the database name. In the main bundle. |
| `src/workspace/`, `src/ui/dashboard/` | The local project index and the dashboard at the site root |
| `src/ui/openEditor.tsx` | Editor entry: joins or opens the project, then starts sync |
| `src/doc/store.ts` | `applyRemote`, `openIds`, and the commit listeners sync hangs on |
| `src/sync/start.ts` | Client, `doc` stream, outbox, pause, restore |
| `src/sync/presence.ts`, `src/ui/Cursors.tsx` | Cursor stream and its overlay |
| `src/sync/assets.ts` | Image chunks |
| `src/sync/history.ts`, `src/ui/history/HistoryPanel.tsx` | Versions, preview, time-lapse |
| `src/sync/share.ts` | Copy link, fork |
| `src/sync/list.ts`, `src/streams/`, `streams/index.html` | The `/streams` page: a read-only tree of `/public/canvas`, listed once per page load. Built only with `VITE_X2_GATEWAY`. |
| `src/doc/demo.ts` | The Demo page added to every new document and new room, loaded as a lazy chunk |
| `docs/server.md` | Running, stopping and reviving the server; deploying |
| `docs/x2-server-plan.md` | The original plan. Historical: the phases and the Cloudflare parts did not happen as written. |

## Measured facts about X2

Found on the server on 2026-11-16, image `ghcr.io/algox2/x2sdk:latest` as pulled that day.

- A 60 KB record is accepted; a 250 KB record is rejected. The exact limit is not known. Document records are capped at 48 000 characters and image chunks at 32 000 bytes.
- A client cannot hold two reads of one stream.
- `x2sup -initdir:<dir>` restarts an instance and its streams survive. Right after a restart the REST read of a stream returned nothing for a short while, while a WebSocket read returned every record.
- The gateway accepts a WebSocket from another origin.
- The REST API refuses writes from a GET, so tokens cannot be minted over it.
- `path -create` has no retention option that I could find.

## Known gaps

- No access control. Anyone with a room link can change or wipe the room, and anyone can create streams.
- The `cursors` stream grows without limit.
- No snapshots: a room's whole `doc` log is read and kept in memory on every load.
- A single node larger than the record limit is rejected by the gateway, and the client does not notice.
- Preview does not lock the canvas; edits made while previewing are discarded.
- A person who drops offline mid-drag leaves others with the half-moved shape until it changes again.
- Two tabs joining an empty room at the same moment both seed it.
- Remote changes are outside undo history.

## Decisions made

- Open room links, no accounts, for now.
- Caddy on the server for TLS, one origin for the site and the gateway. Cloudflare is used for DNS only.
- Random names from an adjective and an animal.
- Images go on X2 streams rather than a separate store, to exercise the SDK.

# Plan: a server for Canvas on x2sdk

Status: draft for review. Nothing here is implemented. Items marked **Decide** need an answer before the matching phase starts; items marked **Unverified** are things I could not confirm from the docs.

## Goal

Give Canvas an optional server so a document can follow its owner across devices, later be shared by link, and later still be edited by several people at once. The server is X2, so the live site also works as a continuous test of the SDK's TypeScript client.

Two rules hold in every phase:

- **Static mode stays the default.** With no gateway configured, Canvas builds and runs exactly as it does today, and the build contains no SDK code.
- **The browser copy stays the source of truth.** IndexedDB autosave keeps working; the server is a second copy that is merged in. An SDK bug or an unreachable server must never lose or block local work.

## What already fits

- `src/doc/store.ts` emits `onCommit(ids)` with the ids of every changed node, for edits, undo and redo alike.
- `src/doc/persist.ts` already turns that into "write these nodes, delete those" with a 400 ms debounce.
- Images are content-addressed: the asset id is the first 16 bytes of the SHA-256 of the file.

So sync is a second listener on `onCommit` that sends the same per-node changes to a stream, and a reader that applies changes arriving from it.

## Architecture

```
browser (canvas.alexvoid.com, static)
  ├─ editor ── IndexedDB (unchanged)
  └─ sync module (lazy chunk, loaded only when sync is on)
        │ wss://x2.alexvoid.com
        ▼
  Cloudflare Tunnel (TLS, no open inbound ports)
        │ ws://localhost:<gateway port>
        ▼
  Linux VM: X2 single node (x2-server image) + data volume
```

Later phases add a small token service and, if chosen, an R2 bucket for images.

### What can run on Cloudflare

| Piece | Cloudflare? | Notes |
| --- | --- | --- |
| Static site | Yes | As today. |
| TLS and `wss://` in front of the gateway | Yes, Tunnel | `cloudflared` on the VM dials out, so the VM needs no public ports. **Unverified:** the Tunnel docs I read list WebSockets but do not spell out limits or idle timeouts; the client's `hb: true` heartbeat should keep a connection alive, to be confirmed in phase 0. |
| Token service (phase 2) | Yes, a Worker | See Auth. |
| Image blobs (if R2 is chosen) | Yes, R2 behind a Worker | See Assets. |
| X2 itself | **No** | See below. |

X2 does not fit Cloudflare Containers. Their docs say all disk is ephemeral and a container that sleeps starts again from a fresh image, there is no always-on setting, and nothing documents control over `/dev/shm` size, seccomp or user namespaces, all three of which X2 needs. It is a stream store, so losing the disk means losing every document.

### Where X2 runs

One Linux VM with Docker or Podman, running the `x2-server` image as a single node.

- Requirements from the x2sdk README: 4 GB of shared memory, and under Docker no seccomp profile (or the custom profile that allows `unshare`). Podman's default profile already works.
- Size: the deploy guide says a non-performance node's memory ceiling is about 15 GB and that an 8 GB host serves the CI benchtests. A Canvas workload is far smaller, so start with 8 GB RAM, 4 vCPU and a separate data volume. **Unverified:** the real floor; measure in phase 0.
- Provider: any. Hetzner or a similar VM is the cheap option; AWS is the one the SDK's Terraform and Ansible target. arm64 and amd64 images both exist in the sample clusters. On an x86 VM the TSC rate must be passed (`X2TSCFREQKHZ`).
- **Decide:** provider.
- **Unverified, and a question for you as an x2sdk developer:** the documented single-machine path is `x2sup -temp`, which reads as a throwaway instance. For a server that keeps documents, the plan assumes a one-node cluster file, `x2fs -create` to make the instance directory, and `x2sup -initdir:` on a mounted data volume, as the AWS playbook does per node. If a simpler durable single-node recipe exists, use it.
- Backups: a scheduled volume snapshot from the provider. Because every browser keeps a full local copy, a lost server loses sharing, not documents.
- The X2 UI (port 3000) signs every session in as `ui`, which can read every stream. Do not expose it; reach it over SSH or a Cloudflare Access-protected hostname.

## Data model on streams

**Decide:** this shape. Recommendation below.

Per document, under the owner's home directory:

- `/home/<user>/canvas/<doc>/ops`: the change log. One record per flush. A record is a JSON object `{ v: 1, client: <id>, set: SceneNode[], del: string[] }`, the same information `persist.ts` writes to IndexedDB.
- `/home/<user>/canvas/<doc>/snap`: full-document snapshots. A record is `{ v: 1, at: <ops position>, nodes: SceneNode[] }`. A client that opens a document reads the last snapshot, then `ops` from `at` to the tail, then follows the tail.
- `/home/<user>/canvas/index`: the list of the user's documents (id, name, time), last record wins.

Rules:

- Merge is last-writer-wins per node, in stream order. That is exact for one person on several devices and good enough for a first multiplayer; ordering conflicts inside one parent's `children` array are the known weak spot and are left for phase 4.
- A client ignores records carrying its own `client` id, since it applied them already.
- Opening `ops` in `lane` mode lets several writers append, with the cluster fixing one order. After a reconnect a pending record may be written twice; applying a node snapshot twice is harmless, so no deduplication is needed.
- A writer adds a snapshot after every N ops records, so load time stays bounded.
- Remote changes are applied outside the undo history, so undo only walks back the local user's edits.

Encoding is plain JSON text records first. Typed records from an X2 schema would be smaller and are a good later test of the schema tooling, but they add a generation step to this repo.

### Assets

**Decide.** Options:

- **A. R2 behind a Worker (recommended for now).** `PUT /asset/<sha>` and `GET /asset/<sha>`. Blobs are immutable and content-addressed, so they cache forever at the edge. Cost: a second service and its own auth check.
- **B. X2 streams.** One stream per asset, the file split into chunk records. Everything stays on X2 and it exercises large payloads, which is useful for the SDK. **Unverified:** the maximum record size, and how the browser client behaves on multi-megabyte reads given that a browser WebSocket cannot be paused.

Start with A, and try B as a deliberate SDK test once documents sync well.

## Auth

The static bundle can hold no secret, so each phase uses the least that works:

| Phase | Who can sync | How |
| --- | --- | --- |
| 0, local | Anyone on localhost | No token; the client logs in as `anon` and uses `/public/canvas/...` on a local instance. |
| 1, personal | You | You mint a token for your own user with `token -create` and paste it into a Sync field in the app. It is kept in `localStorage` on your devices and never in the build. Visitors without a token stay local-only. |
| 2, accounts | Signed-in users | A token service issues a short-lived token per user after a login. |
| 3, sharing | Anyone with the link, read-only | An ACL grants `anon` read on one document's path. |

Token service (phase 2):

- It needs a login. **Decide:** GitHub OAuth is the least work for this audience; email links are the alternative.
- It creates an X2 user per account with caps (`-maxstream`, `-maxopen`, `-maxsession`) and mints tokens with `-ttl`.
- **Unverified:** the REST interface refuses GETs that change the cluster and says edits travel as commands from x2cli or x2ui. So a Worker probably cannot mint over REST. Two ways out: the Worker speaks the X2 protocol over an outbound WebSocket using the TS client, if the client can send commands; or a tiny service on the VM wraps `x2cli` and the Worker calls it through the Tunnel. This is the least certain part of the plan and wants your knowledge of the SDK.

Abuse limits for a public cluster: per-user caps as above, short token lifetimes, and a size cap per document enforced in the client and checked by the token service.

## Changes in this repo

All behind `import.meta.env.VITE_X2_GATEWAY`. When it is unset, Vite replaces it at build time and the bundler should drop the dynamic import, so no chunk is emitted; check `dist/` after the first build to confirm.

| File | Change |
| --- | --- |
| `src/sync/start.ts` (new) | Entry: reads the gateway URL and the stored token, starts the client, wires the two directions. The only module that the editor imports, and only through `import()`. |
| `src/sync/outbox.ts` (new) | Listens to `onCommit`, batches changed nodes on the existing 400 ms cadence, publishes, keeps unsent batches across reconnects. |
| `src/sync/inbox.ts` (new) | Reads snapshot and ops, applies remote node changes to the store. |
| `src/doc/store.ts` | A way to apply remote changes without recording undo history and without re-emitting them to the outbox. |
| `src/doc/persist.ts` | Store the document id and the last applied ops position, so a reload resumes instead of re-reading. |
| `src/doc/assets.ts` | Fetch a missing asset from the server; upload new ones. |
| `src/main.tsx` | After the editor is up, `if (import.meta.env.VITE_X2_GATEWAY) void import("./sync/start")`. |
| `src/ui/...` | A small Sync section: status, token field (phase 1), document list (phase 2). Built from the existing controls in `src/ui/controls`. **Decide** the UX when we get there. |
| `package.json` | The SDK dependency, pinned to a commit. |
| `README.md` | How to run with a local X2. |

### The SDK dependency

You chose a pinned git dependency. Two things stand in the way, both worth fixing in x2sdk itself since they will hit every outside user:

1. **`ts/lib_x2cli` is not a self-contained package.** It imports `../gen/...` by relative path, has no entry points in its `package.json`, and is marked `private`. A git dependency on the `lib_x2cli` subdirectory would arrive without `gen`. The fix is one package rooted at `ts/` (or `lib_x2cli` depending on `gen` as a workspace package), with `exports`.
2. **It ships TypeScript source.** Vite will compile it, but `tsc --noEmit` in this repo will typecheck the SDK's source under this repo's compiler options and TypeScript 7, where the SDK's own sample uses 5.9. Shipping built `.js` plus `.d.ts` avoids that.

Until both are fixed, the fallback is to vendor `ts/lib_x2cli` and `ts/gen` into `vendor/x2` at a recorded commit, with a script that refreshes them. **Decide:** fix the SDK packaging first (recommended, since you can), or vendor now and switch later.

The x2sdk repo is closed until 30 November. Before then a git dependency on `main` would break installs for everyone but beta testers, so this work stays on the `x2-server` branch until that date. On your machine a `pnpm.overrides` link to the local clone gives you the live SDK for dogfooding.

### Performance cost

- **Static mode:** none, if the dead-branch check above holds.
- **Sync on, load:** one extra lazy chunk fetched after the editor is interactive. The client is about 190 KB of source and imports generated code as whole namespaces (`x2_gen.ts` alone is 524 KB of source), so it may not tree-shake well. **Measure** the gzipped chunk in phase 0, and report oversized output to x2sdk.
- **Sync on, running:** the client runs a 100 ms timer and parses frames on the main thread. Outbound work is one `JSON.stringify` of the changed nodes per flush, on the same debounce IndexedDB already uses. Inbound work is a parse plus store updates, and each remote change invalidates node textures like a local edit.
- **If frame time suffers:** move the client into a Worker and pass node batches by `postMessage`. Keep `start.ts` as the only seam so that move does not touch the editor. Not done up front, because it adds a serialization hop that may not be needed.

## Phases

**Phase 0: local spike.** Canvas against `x2sup -temp` on localhost, anonymous, `/public`. One document, ops only, no snapshots, no assets. Answers: does the client bundle and run under Vite 8, what is the chunk size, what is the main-thread cost, does reconnect work.

**Phase 1: personal sync.** The VM, the Tunnel, a durable X2 instance, your own token pasted into the app. Snapshots, assets, resume after reload. This is the dogfooding milestone and needs no token service.

**Phase 2: accounts.** Login, token service, per-user home directories and caps, a document list.

**Phase 3: sharing by link.** Read-only access for `anon` to one document; a viewer mode in the editor.

**Phase 4: multiplayer.** Several writers on one document, presence (cursors and selections on a separate short-lived stream), and a real answer for `children` ordering conflicts.

Each phase ends with a hand-off for a visual check, since nothing here is tested by driving a browser.

## Deploy steps for phase 1

1. Create the VM and attach a data volume.
2. Install Podman (or Docker with the seccomp setting), pull `ghcr.io/algox2/x2-server:<version>`. **Unverified:** the README asks for a GitHub login to pull, the deploy guide says the registry is public.
3. Create the one-node instance on the data volume and start it as a service that restarts on boot.
4. Create your user and mint a token: `user <name> -create`, then keep the printed token.
5. Install `cloudflared`, create a tunnel, and route `x2.alexvoid.com` to the gateway's WebSocket port on localhost.
6. Set `VITE_X2_GATEWAY=wss://x2.alexvoid.com` in the site's build environment and deploy.
7. Paste the token into the Sync field on each of your devices.
8. Turn on provider snapshots for the data volume.

## Risks

- **Alpha client.** `Writer` and `Reader` are marked unstable. Mitigation: a pinned commit, the local-first rule, and a sync kill switch (unset the variable and redeploy).
- **Version skew.** The pinned client and the server image must match. Record both versions together and upgrade them together.
- **A public write surface** once accounts exist. Mitigation: caps, short tokens, no anonymous write outside localhost.
- **Single node.** No redundancy; an outage pauses sync but not editing.

## Decisions needed

1. Scope order: is personal sync, then accounts, then sharing, then multiplayer the order you want?
2. VM provider.
3. Stream layout and JSON encoding as described.
4. Assets on R2 or on X2 streams.
5. Fix the SDK's TS packaging first, or vendor now.
6. Login method for phase 2 (can wait).

# Running Canvas against a local X2

Phase 0 of [the server plan](x2-server-plan.md). Sync is off unless `VITE_X2_GATEWAY` is set, and a build without it contains no SDK code.

## What you need

- A clone of x2sdk next to this repo, at `../x2sdk`. Set `X2SDK_TS=/path/to/x2sdk/ts` if it lives elsewhere.
- A container runtime, since the X2 server is a Linux image. Give its VM at least 6 GB of memory: X2 takes 4 GB of shared memory.

## Start X2

```sh
docker run --rm -it --network host --shm-size=4g --security-opt seccomp=unconfined ghcr.io/algox2/x2sdk:latest
```

Inside the container:

```sh
x2sup -temp -daemon -ui
x2cfg -p
```

`x2cfg -p` prints the instance's ports. The gateway's HTTP port is the value of the first `http<N>port` line, and its address is `http<N>ip` on the same index.

If the pull is refused, log in first: `gh auth token | docker login ghcr.io -u <github user> --password-stdin`.

## Start Canvas

```sh
VITE_X2_GATEWAY=127.0.0.1:<port> pnpm dev
```

With a bare `host:port` the dev server relays `/.well-known/x2` to the gateway, so the page dials its own origin. A full `ws://` or `wss://` URL is dialed directly.

Open `http://localhost:5173/#demo`. The part after `#` names the room, stored on the stream `/public/canvas/demo`. Without a `#room` the page does not sync.

Status lines appear in the browser console with the prefix `[sync]`.

## What phase 0 does

- A tab that joins an empty room publishes its whole local document to it.
- A tab that joins a room with records **replaces its local document** with the room's. Use a room only from an origin whose local document you can lose.
- After that, every commit is sent as the changed nodes, last writer wins per node, in stream order.
- Images are not synced: an image layer shows empty in the other tab.
- Remote changes are not part of undo history.
- Every load reads the room from its first record.

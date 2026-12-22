# The server

One Hetzner Cloud VM serves the site and X2 for `https://canvas.void.engineering`.

- Server: CPX32 (x86, 4 vCPU, 8 GB), Ubuntu 26.04, Helsinki. Log in as `root` with your SSH key. The commands below take its address from `CANVAS_HOST`, for example `export CANVAS_HOST=root@<server address>`.
- Hetzner firewall: inbound TCP 22, 80 and 443 only.
- DNS: `canvas.void.engineering` is an `A` record on Cloudflare, DNS only.

## What runs on it

| Service | What | Files |
| --- | --- | --- |
| `x2` | X2, one node, in a Podman container | `/srv/x2/run.sh`, `/srv/x2/start.sh`, data in `/srv/x2/temp` |
| `caddy` | TLS, the static site, and `/.well-known/x2` forwarded to the gateway on `127.0.0.1:10003` | `/etc/caddy/Caddyfile`, site in `/var/www/canvas` |

Both start on boot. The X2 image is stored on the server and is never pulled again, so the server and the SDK clone used for builds stay on matching versions until you choose to upgrade.

X2 listens on every interface; only the firewall keeps the gateway, the REST API and the console private. Do not open other ports.

## Everyday commands

```sh
ssh "$CANVAS_HOST" systemctl status x2 caddy
ssh "$CANVAS_HOST" systemctl restart x2
ssh "$CANVAS_HOST" systemctl stop x2
ssh "$CANVAS_HOST" journalctl -u x2 -n 50
```

Stopping `x2` takes the rooms offline; the site still loads and each browser keeps its copy. Starting it brings every room back.

The X2 console and the gateway are reachable from your machine through a tunnel:

```sh
ssh -N -L 10003:127.0.0.1:10003 -L 3000:127.0.0.1:3000 "$CANVAS_HOST"
```

Then open `http://localhost:3000`.

## Deploying the site

```sh
pnpm deploy:site
```

It builds with sync on and copies `dist/` to the server named by `CANVAS_HOST`. It needs the x2sdk clone at `../x2sdk` (or `X2SDK_TS`).

## Developing against the server

With the tunnel open:

```sh
VITE_X2_GATEWAY=127.0.0.1:10003 pnpm dev
```

A bare `host:port` makes the dev server relay `/.well-known/x2`, so the page dials its own origin. Status lines appear in the browser console with the prefix `[sync]`.

## Pausing the cost and reviving the demo

Hetzner bills a server for as long as it exists, powered on or off. To stop paying:

1. In the Hetzner console, open the server and take a **snapshot**. It holds the system, the X2 image, the rooms and the certificates. A snapshot costs a small amount per GB a month.
2. **Delete** the server. When asked, keep the **Primary IPv4**: it costs a little while unused, and keeping it means DNS never changes.

To revive it:

1. **Add server**, choose the snapshot as the image, the same type or larger, the kept Primary IP, your SSH key and the same firewall.
2. Wait about a minute. `x2` and `caddy` start on their own and the site is back.

If you did not keep the IP, point the `canvas` record on Cloudflare at the new address; Caddy renews its certificate by itself.

If the server stays deleted for more than about two months, the certificate in the snapshot will have expired. Caddy gets a new one on first boot; nothing to do.

## Starting from nothing

If the snapshot is lost, a new server needs: Podman and Caddy from `apt`, a `podman login ghcr.io` with a GitHub token that has `read:packages`, a pull of `ghcr.io/algox2/x2sdk`, and the four files kept in `server/` in this repo: `run.sh` and `start.sh` go to `/srv/x2/`, `x2.service` to `/etc/systemd/system/`, `Caddyfile` to `/etc/caddy/`. Then `systemctl enable --now x2 caddy`. Rooms come back as people who have them in their browser return.

`/srv/x2/run.sh` reads the CPU's TSC rate, which X2 needs on x86, and runs the container with `--network host --shm-size=4g`, mounting `/srv/x2/temp` at `/x2sdk/temp`.

`/srv/x2/start.sh` runs inside the container: `x2sup -initdir:temp/x2sup-0 -daemon -ui` when the instance exists, `x2sup -temp -daemon -ui` the first time.

`/etc/caddy/Caddyfile`:

```
canvas.void.engineering {
	@gateway path /.well-known/x2
	handle @gateway {
		reverse_proxy 127.0.0.1:10003
	}
	handle {
		root * /var/www/canvas
		encode gzip
		file_server
	}
}
```

## Upgrading X2

Upgrade the server image and the local SDK clone together; a client built from a different revision can be refused by the gateway. On the server: `podman pull ghcr.io/algox2/x2sdk:latest`, then `systemctl restart x2`. Then rebuild and deploy the site. Whether an instance directory survives an upgrade is not known; take a snapshot first.

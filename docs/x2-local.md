# Running Canvas against X2 on a private VM

Phase 0 of [the server plan](x2-server-plan.md). X2 runs on a Hetzner Cloud VM that accepts SSH only; Canvas runs on your machine and reaches the gateway through an SSH tunnel. Sync is off unless `VITE_X2_GATEWAY` is set, and a build without it contains no SDK code.

## What you need on your machine

- A clone of x2sdk next to this repo, at `../x2sdk`. Set `X2SDK_TS=/path/to/x2sdk/ts` if it lives elsewhere.
- An SSH key. Nothing else: no container runtime, no Cloudflare.

## 1. Create the VM

In the [Hetzner Cloud Console](https://console.hetzner.cloud), inside a project:

1. **Security → SSH keys → Add SSH key**: paste the output of `cat ~/.ssh/id_ed25519.pub`.
2. **Firewalls → Create firewall**: one inbound rule, TCP port 22. Delete any other inbound rule. Limiting the source to your own IP is better still.
3. **Servers → Add server**:
   - Location: any that offers Arm64.
   - Image: Ubuntu 24.04.
   - Type: shared vCPU, **Arm64**, 4 vCPU and 8 GB RAM. An x86 type also works but needs the TSC rate passed to the container, see the x2sdk README.
   - Networking: keep the public IPv4.
   - SSH keys: the key from step 1.
   - Firewalls: the firewall from step 2.
   - No volume and no backups for this phase.

Note the server's IP address.

## 2. Start X2 on the VM

```sh
ssh root@<ip>
apt-get update && apt-get install -y podman
tsc=$(cat /sys/devices/system/cpu/cpu0/tsc_freq_khz 2>/dev/null ||
  journalctl -k -b 0 --no-pager | grep -oP 'tsc: (Refined TSC clocksource calibration|Detected) \K[0-9.]+(?= MHz)' |
  tail -1 | awk '{printf "%d", $1*1000}')
echo "tsc=$tsc"
podman run -d --name x2 --network host --shm-size=4g -e X2TSCFREQKHZ=$tsc ghcr.io/algox2/x2sdk:latest sleep infinity
podman exec -it -w /x2sdk x2 bash
```

The `tsc=` lines read the CPU's cycle-counter rate, which X2 needs on an x86 VM. `echo` should print a number; if it prints nothing, `x2sup` will stop with `algo_lib.no_tsc_freq`. On an Arm64 server the value is empty and ignored.

Inside the container:

```sh
x2sup -temp -daemon -ui
x2cfg -p
```

`x2cfg -p` prints the instance's ports. The gateway's HTTP port is the value of the first `http<N>port` line. Leave the container with `exit`; it keeps running.

If the pull is refused, the registry needs a login. Make a GitHub token with only the `read:packages` scope and run `podman login ghcr.io -u <github user>` on the VM.

The instance is temporary: `podman rm -f x2` removes it and every stream it holds.

## 3. Open the tunnel

On your machine, in its own terminal:

```sh
ssh -N -L <port>:127.0.0.1:<port> -L 3000:127.0.0.1:3000 root@<ip>
```

The gateway is now at `127.0.0.1:<port>` on your machine and the X2 console at `http://localhost:3000`.

## 4. Start Canvas

```sh
VITE_X2_GATEWAY=127.0.0.1:<port> pnpm dev
```

With a bare `host:port` the dev server relays `/.well-known/x2` to the gateway, so the page dials its own origin. A full `ws://` or `wss://` URL is dialed directly.

Open `http://localhost:5173/`. Right-click the canvas and choose **Share as a room**: the document is copied into a new room, the link is copied to the clipboard, and the page reloads into the room. Open the link in a second tab.

Status lines appear in the browser console with the prefix `[sync]`.

## How rooms behave

- A room is the part of the URL after `#`. Its document lives on the stream `/public/canvas/<room>/doc`.
- Each room has its own browser database, `canvas-room-<room>`, so a room never touches the local document. Entering or leaving a room reloads the page.
- A tab that joins an empty room publishes its copy to it. A tab that joins a room with records takes the room's document.
- Every commit is sent as the changed nodes, last writer wins per node, in stream order.
- Images are not synced yet: an image layer shows empty for other people.
- Remote changes are not part of undo history.
- Every load reads the room from its first record.

## Stopping

Delete the server in the console to stop paying for it. Hetzner bills a stopped server as well as a running one.

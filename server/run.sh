#!/bin/sh
tsc=$(cat /sys/devices/system/cpu/cpu0/tsc_freq_khz 2>/dev/null ||
  journalctl -k -b 0 --no-pager | grep -oP "tsc: (Refined TSC clocksource calibration|Detected) \K[0-9.]+(?= MHz)" |
  tail -1 | awk "{printf \"%d\", \$1*1000}")
exec podman run --rm --replace --name x2 --pull=never --network host --shm-size=4g \
  --stop-timeout 20 -e X2TSCFREQKHZ="$tsc" \
  -v /srv/x2/temp:/x2sdk/temp -v /srv/x2/start.sh:/start.sh:ro \
  ghcr.io/algox2/x2sdk:latest sh /start.sh

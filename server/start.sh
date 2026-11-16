#!/bin/sh
cd /x2sdk
export PATH=bin:$PATH
rm -f temp/x2sup-0/*.pid temp/x2ui-nginx.pid
if [ -d temp/x2sup-0 ]; then
  x2sup -initdir:temp/x2sup-0 -daemon -ui </dev/null
else
  x2sup -temp -daemon -ui </dev/null
fi
stop() {
  kill -TERM "$(cat temp/x2sup-0/dev1.x2sup-0-0.pid)" 2>/dev/null
  sleep 5
  exit 0
}
trap stop TERM INT
while :; do sleep 3600 & wait $!; done

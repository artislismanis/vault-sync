#!/bin/sh
# Fails unless <image> starts and /healthz answers "ok":true. It reads the body,
# as the status is 200 even with the store down.
# Needs the store of docker-compose.dev.yml on port 9000.
image="${1:?usage: smoke-image.sh <image>}"
wait="${SMOKE_WAIT_SECONDS:-60}"
name="vault-sync-smoke-$$"

docker run -d --name "$name" -p 127.0.0.1::8080 \
  --add-host host.docker.internal:host-gateway \
  -e S3_ENDPOINT=http://host.docker.internal:9000 \
  -e S3_ACCESS_KEY=vaultsync \
  -e S3_SECRET_KEY=vaultsync-dev-secret \
  -e S3_BUCKET=vault-sync-dev \
  "$image" >/dev/null || exit 1
trap 'docker rm -f "$name" >/dev/null' EXIT

end=$(($(date +%s) + wait))
while :; do
  addr="$(docker port "$name" 8080 2>/dev/null | head -n 1)"
  body="$(curl -s --max-time 5 "http://$addr/healthz")"
  case "$body" in
    *'"ok":true'*)
      echo "$image answered $body"
      exit 0
      ;;
  esac
  [ "$(date +%s)" -lt "$end" ] || break
  sleep 1
done
echo "::error::$image did not answer /healthz with ok:true in ${wait}s. Last reply: $body"
docker logs "$name" 2>&1
exit 1

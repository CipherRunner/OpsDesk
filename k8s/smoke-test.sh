#!/usr/bin/env bash
#
# Checks a running cluster through the Ingress: ./k8s/smoke-test.sh react
# Needs the demo users. Leaves one ticket behind.

set -euo pipefail

frontend=${1:?Usage: ./k8s/smoke-test.sh react|angular}
url=http://localhost
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

pass() { echo "ok    $1"; }
fail() { echo "FAIL  $1" >&2; exit 1; }

# request EXPECTED_STATUS DESCRIPTION CURL_ARGUMENTS... - the body ends up in $work/body
request() {
  local expected=$1 description=$2 status
  shift 2
  status=$(curl --silent --max-time 20 --output "$work/body" --write-out '%{http_code}' "$@" || true)
  [ "$status" = "$expected" ] || fail "$description: expected $expected, got $status"
  pass "$description"
}

body_contains() { grep -qF -- "$1" "$work/body" || fail "$2"; }

# json_value KEY - the first string or number with this key in the body
json_value() { grep -oE "\"$1\":(\"[^\"]*\"|[0-9]+)" "$work/body" | head -n 1 | sed -E 's/^"[^"]*"://; s/"//g'; }

kube() { kubectl --context kind-opsdesk --namespace opsdesk "$@"; }

json='Content-Type: application/json'
mcp_accept='Accept: application/json, text/event-stream'

# The ingress controller learns about a ready pod a moment after Kubernetes does.
wait_for_backend() {
  for _ in {1..60}; do
    [ "$(curl --silent --max-time 5 --output /dev/null --write-out '%{http_code}' "$url/api/me" || true)" != 401 ] || return 0
    sleep 1
  done
  fail "the backend does not answer through the Ingress"
}

wait_for_backend

case "$frontend" in
  react) marker='id="root"' ;;
  angular) marker='<app-root' ;;
  *) fail "unknown frontend $frontend" ;;
esac
request 200 "$frontend frontend" "$url/login"
body_contains "$marker" "this is not the $frontend frontend"
request 200 "/mcp-tokens is a page of the frontend" "$url/mcp-tokens"
body_contains "$marker" "/mcp-tokens did not reach the frontend"

request 200 "login" --cookie-jar "$work/cookies" --header "$json" \
  --data '{"username":"requester","password":"requester12345"}' "$url/api/auth/login"
request 200 "session restored from the cookie" --cookie "$work/cookies" --cookie-jar "$work/cookies" \
  --header 'X-Requested-With: smoke-test' --request POST "$url/api/auth/refresh"
access="Authorization: Bearer $(json_value token)"

request 201 "create a ticket" --header "$access" --header "$json" \
  --data '{"title":"Smoke test","description":"Created by smoke-test.sh","priority":"LOW"}' "$url/api/tickets"
ticket=$(json_value id)

request 201 "create an MCP token" --header "$access" --header "$json" \
  --data '{"name":"Smoke test","scope":"READ","expiresInDays":1}' "$url/api/mcp-tokens"
mcp="Authorization: Bearer $(json_value token)"
initialize='{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"smoke-test","version":"1"}}}'
request 401 "/mcp without a token" --header "$json" --header "$mcp_accept" --data "$initialize" "$url/mcp"
request 200 "/mcp with an MCP token" --header "$mcp" --header "$json" --header "$mcp_accept" --data "$initialize" "$url/mcp"
body_contains '"serverInfo"' "/mcp did not answer as an MCP server"

old_pod=$(kube get pod postgres-0 --output 'jsonpath={.metadata.uid}')
kube delete pod postgres-0 > /dev/null
kube rollout status statefulset/postgres --timeout=120s > /dev/null
[ "$(kube get pod postgres-0 --output 'jsonpath={.metadata.uid}')" != "$old_pod" ] || fail "PostgreSQL pod was not replaced"
# The backend may look for the old address for up to 30 seconds, as long as the JVM caches DNS.
for _ in {1..30}; do
  [ "$(curl --silent --max-time 5 --output /dev/null --write-out '%{http_code}' --header "$access" "$url/api/tickets/$ticket" || true)" != 200 ] || break
  sleep 2
done
request 200 "ticket survives a new PostgreSQL pod" --header "$access" "$url/api/tickets/$ticket"

request 204 "logout" --cookie "$work/cookies" --cookie-jar "$work/cookies" \
  --header 'X-Requested-With: smoke-test' --request POST "$url/api/auth/logout"

echo "All checks passed."

#!/usr/bin/env bash
#
# Starts OpsDesk with Docker Compose and one of the two frontends.
#
# The choice is stored as COMPOSE_PROFILES in .env, which is not under version control. Compose
# reads the same line, so plain "docker compose" commands work with the chosen frontend, too.

set -euo pipefail
cd "$(dirname "$0")"

usage() {
  cat <<'EOF'
Usage: ./start.sh [react | angular | --choose]

  (no argument)    start with the saved frontend; ask on the first run
  react, angular   start with this frontend and save the choice
  --choose         ask again
EOF
}

saved_choice() {
  if [ -f .env ]; then
    sed -n 's/^COMPOSE_PROFILES=//p' .env | tr -d '\r"'
  fi
}

save_choice() {
  local other_lines=""
  if [ -f .env ]; then
    other_lines=$(grep -v '^COMPOSE_PROFILES=' .env || true)
  fi
  printf '%s\n' ${other_lines:+"$other_lines"} "COMPOSE_PROFILES=$1" > .env
}

ask() {
  if [ ! -t 0 ]; then
    echo "No frontend chosen. Run ./start.sh react or ./start.sh angular." >&2
    exit 1
  fi

  local answer
  while true; do
    read -r -p "React or Angular? " answer
    case "${answer,,}" in
      react | r) choice=react; return ;;
      angular | a) choice=angular; return ;;
      *) echo "Please type react or angular." ;;
    esac
  done
}

[ $# -le 1 ] || { usage >&2; exit 2; }

case "${1:-}" in
  react | angular) choice=$1 ;;
  --choose) ask ;;
  "")
    choice=$(saved_choice)
    [ "$choice" = react ] || [ "$choice" = angular ] || ask
    ;;
  -h | --help) usage; exit 0 ;;
  *) usage >&2; exit 2 ;;
esac

if [ "$choice" = react ]; then
  service=frontend other_service=frontend-angular
else
  service=frontend-angular other_service=frontend
fi

# An exported variable takes precedence over the line in .env.
export COMPOSE_PROFILES=$choice

echo "Starting OpsDesk with the $choice frontend..."

# Build first: if that fails, the frontend that is running now stays up.
docker compose build
save_choice "$choice"

# Both frontends use the same port. Only the container is removed; the database volume stays.
COMPOSE_PROFILES=react,angular docker compose rm --stop --force "$other_service"
docker compose up --detach --wait

echo "OpsDesk ($choice) is running at http://localhost:$(docker compose port "$service" 8080 | sed 's/.*://')"

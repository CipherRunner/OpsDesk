#!/usr/bin/env bash
#
# Starts OpsDesk with Docker Compose or in a local Kubernetes cluster (kind), and with one of the
# two frontends.
#
# The choice is stored in .env, which is not under version control. Compose reads COMPOSE_PROFILES
# from the same file, so plain "docker compose" commands work with the chosen frontend, too.

set -euo pipefail
cd "$(dirname "$0")"

usage() {
  cat <<'EOF'
Usage: ./start.sh [compose | k8s] [react | angular]
       ./start.sh --choose

  (no argument)    start with the saved choice; ask on the first run
  react, angular   start with this frontend and save the choice; uses Docker Compose
  compose, k8s     start with Docker Compose or in Kubernetes and save the choice
  --choose         ask again
EOF
}

usage_error() {
  usage >&2
  exit 2
}

saved() {
  if [ -f .env ]; then
    sed -n "s/^$1=//p" .env | tr -d '\r"'
  fi
}

save_choice() {
  local other_lines=""
  if [ -f .env ]; then
    other_lines=$(grep -v -e '^COMPOSE_PROFILES=' -e '^OPS_DESK_PLATFORM=' .env || true)
  fi
  printf '%s\n' ${other_lines:+"$other_lines"} "COMPOSE_PROFILES=$frontend" "OPS_DESK_PLATFORM=$platform" > .env
}

require_terminal() {
  if [ ! -t 0 ]; then
    echo "$1" >&2
    exit 1
  fi
}

ask_platform() {
  require_terminal "No platform chosen. Run ./start.sh compose or ./start.sh k8s."

  local answer
  while true; do
    read -r -p "Compose or Kubernetes? " answer
    case "${answer,,}" in
      compose | c) platform=compose; return ;;
      kubernetes | k8s | k) platform=k8s; return ;;
      *) echo "Please type compose or kubernetes." ;;
    esac
  done
}

ask_frontend() {
  require_terminal "No frontend chosen. Run ./start.sh $platform react or ./start.sh $platform angular."

  local answer
  while true; do
    read -r -p "React or Angular? " answer
    case "${answer,,}" in
      react | r) frontend=react; return ;;
      angular | a) frontend=angular; return ;;
      *) echo "Please type react or angular." ;;
    esac
  done
}

start_compose() {
  local service other_service
  if [ "$frontend" = react ]; then
    service=frontend other_service=frontend-angular
  else
    service=frontend-angular other_service=frontend
  fi

  # An exported variable takes precedence over the line in .env.
  export COMPOSE_PROFILES=$frontend

  # Build first: if that fails, the frontend that is running now stays up.
  docker compose build
  save_choice

  # Both frontends use the same port. Only the container is removed; the database volume stays.
  COMPOSE_PROFILES=react,angular docker compose rm --stop --force "$other_service"
  docker compose up --detach --wait

  echo "OpsDesk ($frontend) is running at http://localhost:$(docker compose port "$service" 8080 | sed 's/.*://')"
}

cluster=opsdesk
secret_file=k8s/base/secret.env

# Always names the cluster, so no other one can be changed by accident.
kube() {
  kubectl --context "kind-$cluster" "$@"
}

require_kubernetes_tools() {
  local tool
  for tool in kind kubectl; do
    if ! command -v "$tool" > /dev/null; then
      echo "$tool is not installed or not in PATH. See https://kind.sigs.k8s.io/docs/user/quick-start/ and https://kubernetes.io/docs/tasks/tools/." >&2
      exit 1
    fi
  done
}

start_cluster() {
  if kind get clusters 2> /dev/null | grep -qx "$cluster"; then
    # Does nothing if the node is already running.
    docker start "$cluster-control-plane" > /dev/null
    kind export kubeconfig --name "$cluster" --quiet
  else
    kind create cluster --config k8s/kind-config.yaml
  fi

  # The API server needs a moment after the node has started.
  for _ in {1..30}; do
    if kube wait --for=condition=Ready nodes --all --timeout=60s > /dev/null 2>&1; then
      return
    fi
    sleep 2
  done
  echo "The cluster did not become ready. Check: docker logs $cluster-control-plane" >&2
  exit 1
}

create_secret_file() {
  [ ! -f "$secret_file" ] || return 0

  # PostgreSQL keeps the password its volume was created with, so a new one would lock us out.
  if kube get pvc data-postgres-0 --namespace opsdesk > /dev/null 2>&1; then
    echo "$secret_file is missing, but the cluster already has a database that needs its password." >&2
    echo "Restore the file, or delete the cluster and its data: kind delete cluster --name $cluster" >&2
    exit 1
  fi

  printf '%s\n' "POSTGRES_PASSWORD=$(openssl rand -hex 24)" "OPS_DESK_JWT_SECRET=$(openssl rand -hex 32)" > "$secret_file"
  echo "Created $secret_file with random values."
}

start_kubernetes() {
  require_kubernetes_tools

  local image=opsdesk-frontend directory=frontend
  if [ "$frontend" = angular ]; then
    image=opsdesk-frontend-angular directory=frontend-angular
  fi

  # Build first: if that fails, the version that is running now stays up.
  docker build --tag opsdesk-backend:local backend
  docker build --tag "$image:local" "$directory"
  save_choice

  start_cluster
  create_secret_file
  # There is no registry: the images go straight into the node.
  kind load docker-image --name "$cluster" opsdesk-backend:local "$image:local"

  local already_deployed=false
  if kube get deployment backend --namespace opsdesk > /dev/null 2>&1; then
    already_deployed=true
  fi

  kube apply --kustomize k8s/ingress-controller
  kube apply --kustomize "k8s/overlays/$frontend"

  # The tag is always "local", so Kubernetes does not notice a new image by itself.
  if [ "$already_deployed" = true ]; then
    kube rollout restart deployment/backend deployment/frontend --namespace opsdesk
  fi

  kube rollout status deployment/traefik --namespace traefik --timeout=300s
  local workload
  for workload in statefulset/postgres deployment/backend deployment/frontend; do
    if ! kube rollout status "$workload" --namespace opsdesk --timeout=300s; then
      kube get pods --namespace opsdesk >&2
      exit 1
    fi
  done

  echo "OpsDesk ($frontend) is running at http://localhost"
}

platform="" frontend=""
if [ "${1:-}" = --choose ]; then
  [ $# -eq 1 ] || usage_error
  ask_platform
  ask_frontend
else
  for argument in "$@"; do
    case "$argument" in
      compose | k8s) [ -z "$platform" ] || usage_error; platform=$argument ;;
      react | angular) [ -z "$frontend" ] || usage_error; frontend=$argument ;;
      -h | --help) usage; exit 0 ;;
      *) usage_error ;;
    esac
  done

  # A frontend alone has always meant Compose.
  if [ -z "$platform" ] && [ -n "$frontend" ]; then
    platform=compose
  fi

  saved_frontend=$(saved COMPOSE_PROFILES)
  case "$saved_frontend" in react | angular) ;; *) saved_frontend="" ;; esac

  if [ -z "$platform" ]; then
    platform=$(saved OPS_DESK_PLATFORM)
    case "$platform" in
      compose | k8s) ;;
      # A choice saved before Kubernetes was supported.
      *) if [ -n "$saved_frontend" ]; then platform=compose; else ask_platform; fi ;;
    esac
  fi

  frontend=${frontend:-$saved_frontend}
  [ -n "$frontend" ] || ask_frontend
fi

if [ "$platform" = k8s ]; then
  echo "Starting OpsDesk with the $frontend frontend in Kubernetes..."
  start_kubernetes
else
  echo "Starting OpsDesk with the $frontend frontend..."
  start_compose
fi

# Browsers do not separate cookies by port, so signing in to one stack ends the session in the other.
if [ -n "$(docker ps --quiet --filter "name=^$cluster-control-plane$")" ] &&
  [ -n "$(COMPOSE_PROFILES=$frontend docker compose ps --quiet backend)" ]; then
  echo "Note: Compose and Kubernetes are both running and share the login cookie on localhost."
  echo "Stop one of them: docker compose stop, or docker stop $cluster-control-plane"
fi

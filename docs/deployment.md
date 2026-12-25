# Deployment Preparation

OpsDesk is not currently deployed by this repository. This document captures the minimum configuration needed for a future staging or production-like deployment without adding cloud infrastructure, registry credentials, Terraform, or a monitoring stack. It also describes the [local Kubernetes setup](#local-kubernetes), which is not a production deployment.

## Deployment Shape

- Run PostgreSQL 16 as the persistent database.
- Run the backend as a Spring Boot container listening on port `8080`.
- Run one frontend, React or Angular, as an unprivileged Nginx container listening on port `8080`. Both have the same features and need the same configuration.
- Let the frontend proxy `/api` requests to the backend service. Its Nginx configuration expects the backend at `http://backend:8080`.
- Route `/mcp` directly to the backend if MCP clients should reach it from outside. The frontend does not proxy this path.
- Run exactly one backend instance, because MCP sessions are kept in memory.
- Let Flyway run database migrations during backend startup.
- Keep demo data disabled for production-like environments.

The provided `docker-compose.prod.yml` is intended as a simple production-like reference for a single Docker host. It builds local images and does not push anything to a registry.

## Choosing the Frontend

`docker-compose.prod.yml` uses the same profiles as the local stack: `react` starts the `frontend` service and `angular` starts `frontend-angular`. Set the profile through `COMPOSE_PROFILES`; without it every Compose command stops with an error. `start.sh` is meant for the local stack only.

```bash
COMPOSE_PROFILES=angular docker compose -f docker-compose.prod.yml up -d --build
```

Both frontends publish `FRONTEND_PORT`, so remove the running one before switching. The database volume is not affected:

```bash
COMPOSE_PROFILES=react docker compose -f docker-compose.prod.yml rm --stop --force frontend
COMPOSE_PROFILES=angular docker compose -f docker-compose.prod.yml up -d --build
```

Compose also reads a `.env` file in the project directory, including a choice saved there by `start.sh`. A variable set in the environment takes precedence.

The release workflow publishes one image per frontend: `opsdesk-frontend` (React) and `opsdesk-frontend-angular`.

## Local Kubernetes

`k8s/` contains manifests for a local kind cluster. `./start.sh k8s react` or `./start.sh k8s angular` builds the images and starts everything at `http://localhost`; see the [README](../README.md#kubernetes-setup) for the steps and daily commands.

| Path | Content |
| --- | --- |
| `k8s/kind-config.yaml` | One-node cluster, Kubernetes 1.35, reachable only from this computer on port 80 |
| `k8s/ingress-controller/` | Traefik as ingress controller, without Helm or CRDs |
| `k8s/base/` | PostgreSQL, backend, frontend, Ingress, ConfigMaps, and Secret |
| `k8s/overlays/react`, `k8s/overlays/angular` | The base with the image of one frontend |
| `k8s/smoke-test.sh` | Checks the running cluster through the Ingress |

### Design Decisions

- **Ingress controller.** ingress-nginx has been retired since March 2026. Traefik is maintained and supports the standard Ingress API. `strictPrefixMatching` makes it compare paths as Kubernetes specifies; otherwise `/mcp` would also match the frontend page `/mcp-tokens`.
- **PostgreSQL** is a StatefulSet with a PersistentVolumeClaim, so a new pod gets the same data. It has no liveness probe, which could interrupt a crash recovery.
- **Backend updates** use the `Recreate` strategy, so two pods with separate MCP sessions never run side by side. The price is a short interruption.
- **Probes.** The startup probe allows up to three minutes for Flyway and Spring. Readiness includes the database. Liveness does not, because restarting the backend would not repair PostgreSQL.
- **Containers** run as non-root users without Linux capabilities, and every container has resource requests and limits.

### Applying the Manifests by Hand

`start.sh` runs the same steps. `k8s/base/secret.env` must exist; `k8s/base/secret.env.example` shows its format.

```bash
kind create cluster --config k8s/kind-config.yaml
docker build -t opsdesk-backend:local backend
docker build -t opsdesk-frontend-angular:local frontend-angular
kind load docker-image --name opsdesk opsdesk-backend:local opsdesk-frontend-angular:local
kubectl --context kind-opsdesk apply -k k8s/ingress-controller
kubectl --context kind-opsdesk apply -k k8s/overlays/angular
```

After rebuilding an image with the same tag, load it again and restart the pods:

```bash
kubectl --context kind-opsdesk -n opsdesk rollout restart deployment/backend deployment/frontend
```

### What a Real Cluster Would Need

The manifests are not ready for a shared or public cluster. At least these points would have to change:

- HTTPS at the Ingress and `OPS_DESK_REFRESH_COOKIE_SECURE=true`. Without HTTPS on a host other than localhost, browsers also provide no Web Locks, which the frontends use to coordinate session refreshes between tabs.
- `OPS_DESK_DEMO_DATA_ENABLED=false`.
- Images from a registry with a unique tag per version instead of `local`.
- Secrets from a secrets manager. A Kubernetes Secret is only Base64-encoded.
- Backups of the database, or a managed PostgreSQL. In kind the volume is deleted together with the cluster.
- A shared MCP session store, or routing by the `Mcp-Session-Id` header, before running more than one backend replica.

## Required Environment Variables

For `docker-compose.prod.yml`, set these values outside the repository before running the stack:

| Variable | Required | Notes |
| --- | --- | --- |
| `COMPOSE_PROFILES` | Yes | Frontend to run: `react` or `angular`. A misspelled value starts the stack without a frontend. |
| `POSTGRES_PASSWORD` | Yes | Secret password for PostgreSQL and the backend datasource. |
| `OPS_DESK_JWT_SECRET` | Yes | Secret used to sign JWTs. Use a long random value and do not use the development fallback. |
| `OPS_DESK_ACCESS_TOKEN_TTL` | No | Access token lifetime as an ISO-8601 duration. Defaults to `PT15M`. |
| `OPS_DESK_REFRESH_TOKEN_TTL` | No | Refresh token lifetime. Defaults to `P7D`. |
| `OPS_DESK_REFRESH_COOKIE_SECURE` | No | Defaults to `true`, which requires HTTPS. Do not disable it outside local runs. |
| `OPS_DESK_MCP_TOKEN_DEFAULT_TTL` | No | Default MCP token lifetime in whole days. Defaults to `P30D`. |
| `OPS_DESK_MCP_TOKEN_MAX_TTL` | No | Longest MCP token lifetime a user can choose. Defaults to `P90D`. |
| `POSTGRES_DB` | No | Database name. Defaults to `opsdesk`. |
| `POSTGRES_USER` | No | Database user. Defaults to `opsdesk`. |
| `FRONTEND_PORT` | No | Host port for the frontend container. Defaults to `3000`. |

If the backend is deployed outside Compose, as in `k8s/base`, provide the equivalent Spring datasource variables directly:

| Variable | Required | Notes |
| --- | --- | --- |
| `SPRING_DATASOURCE_URL` | Yes | JDBC URL for the PostgreSQL database. |
| `SPRING_DATASOURCE_USERNAME` | Yes | Database username. |
| `SPRING_DATASOURCE_PASSWORD` | Yes | Database password. Keep it secret. |
| `OPS_DESK_JWT_SECRET` | Yes | Long random JWT signing secret. Keep it secret. |
| `OPS_DESK_DEMO_DATA_ENABLED` | Recommended | Set to `false` for staging or production-like environments. |

## Secret Handling

- Do not commit real `.env`, `.env.production`, registry credentials, database passwords, JWT secrets, or cloud credentials.
- The repository `.gitignore` excludes `.env` and `.env.*`, except for `.env.example`, and `k8s/base/secret.env`.
- Store real values in the deployment environment, a local untracked env file, or a secrets manager managed outside this repository.
- Use temporary dummy values only when validating Compose syntax locally.

## Production-Like Startup Assumptions

- Docker and Docker Compose are available on the target host.
- The database volume is persistent and backed up by host-level processes outside this repository.
- Users reach the frontend over HTTPS; browsers do not store the `Secure` refresh cookie from a plain HTTP host.
- TLS termination, domain routing, and any public reverse proxy are provided outside this Compose file.
- The backend can reach PostgreSQL at the configured datasource URL.
- The frontend is served from the same origin as `/api`, or an external reverse proxy preserves that path.
- `/actuator/health` remains available for a basic backend health check, and `/actuator/health/liveness` and `/actuator/health/readiness` for Kubernetes probes.
- With demo data disabled, initial users must be created through the existing application flow.

## Local Validation

Validate the default local Compose file:

```bash
COMPOSE_PROFILES=react docker compose config
COMPOSE_PROFILES=angular docker compose config
```

Validate the production-like Compose file with temporary local values:

```powershell
$env:COMPOSE_PROFILES = 'angular'
$env:POSTGRES_PASSWORD = '<local-validation-only>'
$env:OPS_DESK_JWT_SECRET = '<local-validation-only-long-random-string>'
docker compose -f docker-compose.prod.yml config
Remove-Item Env:\COMPOSE_PROFILES
Remove-Item Env:\POSTGRES_PASSWORD
Remove-Item Env:\OPS_DESK_JWT_SECRET
```

Render the Kubernetes manifests without a cluster (`k8s/base/secret.env` must exist):

```bash
kubectl kustomize k8s/overlays/react
kubectl kustomize k8s/overlays/angular
```

Run the existing checks before using any deployment artifact:

```powershell
cd backend
.\mvnw.cmd test

cd ..\frontend
npm ci
npm run lint
npm test
npm run build

cd ..\frontend-angular
npm ci
npm run lint
npm test
npm run build
```

The end-to-end tests are described in the [README](../README.md#test-execution-commands).

On Unix-like shells, run the Maven wrapper as `./mvnw test` from `backend/`.

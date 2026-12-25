# OpsDesk 
# Java 21 · Spring Boot 3 · React or Angular · PostgreSQL · Docker · Kubernetes · GitHub Actions


[![Release](https://github.com/CipherRunner/OpsDesk/actions/workflows/release.yml/badge.svg)](https://github.com/CipherRunner/OpsDesk/actions/workflows/release.yml)

[![CI](https://github.com/CipherRunner/OpsDesk/actions/workflows/ci.yml/badge.svg)](https://github.com/CipherRunner/OpsDesk/actions/workflows/ci.yml)

## Project Overview

OpsDesk is a monolithic fullstack IT service desk application for managing support tickets in a small helpdesk workflow. The repository contains a Spring Boot backend, two interchangeable TypeScript frontends (React and Angular), PostgreSQL persistence, Docker Compose and local Kubernetes setups, automated tests, and GitHub Actions workflows.

The application is intentionally kept as one project with these modules:

- `backend/` - Java Spring Boot REST API
- `frontend/` - React single-page application served by Vite in development and Nginx in Docker
- `frontend-angular/` - Angular single-page application with the same features, served by the Angular CLI in development and Nginx in Docker
- `e2e/` - Playwright tests that run unchanged against either frontend
- `k8s/` - Kubernetes manifests for a local kind cluster

## Quick Start

You need Docker and, on Windows, Git Bash. Kubernetes also needs [kind](https://kind.sigs.k8s.io/docs/user/quick-start/) and kubectl.

```bash
./start.sh
```

The first start asks two questions and saves the answers:

| Question | Choices |
| --- | --- |
| Compose or Kubernetes? | Compose runs at `http://localhost:3000`, Kubernetes at `http://localhost`. |
| React or Angular? | Both frontends have the same features. Only one runs at a time. |

Then sign in with a [demo user](#example-demo-users), for example `agent` / `agent12345`.

To skip the questions, name the choice:

| Command | Effect |
| --- | --- |
| `./start.sh` | Start with the saved choice. |
| `./start.sh react` or `./start.sh angular` | Docker Compose with this frontend. |
| `./start.sh k8s react` or `./start.sh k8s angular` | Kubernetes with this frontend. |
| `./start.sh --choose` | Ask again. |

From PowerShell, open Git Bash or run `& "C:\Program Files\Git\bin\bash.exe" start.sh`.

## Main Features

- JWT login with protected frontend routes.
- Short-lived access tokens with rotating refresh tokens, reuse detection, and server-side logout.
- Personal, revocable tokens for MCP clients with read-only or read-write permissions.
- Role model with `ADMIN`, `AGENT`, and `REQUESTER`.
- Demo users and demo tickets when demo data is enabled.
- Ticket creation for authenticated non-agent users.
- Ticket list with status and priority filters.
- Ticket detail view with status, priority, and assignee updates for admins and agents.
- Requester-scoped ticket visibility.
- Ticket comments.
- Ticket audit records for creation, status changes, priority changes, assignee changes, and comments.
- Flyway-managed database schema.
- React and Angular frontends with the same pages, texts, styles, and session rules.
- Backend unit and integration tests, including PostgreSQL-backed integration tests with Testcontainers.
- Unit tests for both frontends and one shared end-to-end suite.

## Screenshots

<img src="docs/screenshots/login_page.png" alt="Login screen" width="760">

<img src="docs/screenshots/queue_page.png" alt="Tickets list" width="760">

<img src="docs/screenshots/ticket_page.png" alt="Ticket detail" width="760">

## Tech Stack

### Backend

- Java 21
- Spring Boot 3.5
- Spring Web
- Spring Security with JWT bearer authentication
- Spring Data JPA
- PostgreSQL
- Flyway database migrations
- Maven wrapper
- JUnit, Mockito, AssertJ, MockMvc, and Testcontainers

### Frontends

| | React (`frontend/`) | Angular (`frontend-angular/`) |
| --- | --- | --- |
| Version | React 19 | Angular 22, standalone components |
| Language | TypeScript | TypeScript, strict mode |
| State | Context, TanStack Query | Services and signals |
| HTTP | Axios with interceptors | `HttpClient` with an interceptor, `httpResource` |
| Routing | React Router | Angular Router with guards and lazy routes |
| Forms | Controlled components | Reactive forms |
| Build | Vite | Angular CLI |
| Tests | Vitest, Testing Library | Vitest, Testing Library |
| Lint | ESLint | ESLint with angular-eslint |

They differ in one visible way: React caches server data and retries failed reads through TanStack Query, while Angular loads data when a page opens and reports errors at once.

### End-to-end tests

- Playwright

### DevOps

- Dockerfiles for the backend and both frontends
- Docker Compose with PostgreSQL, the backend, and one frontend chosen by profile
- Kubernetes manifests with Kustomize overlays for React and Angular, run locally in kind with Traefik as ingress controller
- GitHub Actions for CI and image publishing

## Architecture Overview

```mermaid
flowchart LR
    Browser["Browser"] --> Frontend
    subgraph Frontend["One frontend, Nginx"]
        React["React SPA"]
        Angular["Angular SPA"]
    end
    Assistant["AI assistant<br/>MCP client"]
    subgraph Backend["Spring Boot backend"]
        REST["REST API<br/>/api"]
        MCP["MCP server<br/>/mcp"]
    end
    Frontend -->|"/api requests + JWT"| REST
    Assistant -->|"/mcp requests + MCP token"| MCP
    Backend --> Security["Spring Security<br/>JWT and MCP tokens"]
    Backend --> Services["User, ticket, comment, audit services"]
    Services --> JPA["Spring Data JPA"]
    JPA --> Database[("PostgreSQL")]
    Backend --> Flyway["Flyway migrations"]
```

The same containers run in Docker Compose and in Kubernetes. In Kubernetes all requests enter through one Ingress:

```mermaid
flowchart LR
    Client["Browser or MCP client<br/>http://localhost"] --> Traefik
    subgraph Cluster["kind cluster"]
        Traefik["Traefik<br/>ingress controller"]
        subgraph Namespace["Namespace opsdesk"]
            FrontendPod["Deployment frontend<br/>React or Angular overlay"]
            BackendPod["Deployment backend<br/>1 replica"]
            Postgres["StatefulSet postgres"]
            Volume[("Persistent volume")]
        end
    end
    Traefik -->|"/"| FrontendPod
    Traefik -->|"/mcp"| BackendPod
    FrontendPod -->|"/api"| BackendPod
    BackendPod --> Postgres
    Postgres --> Volume
```

## Roadmap
- [x] Docker Compose + CI pipeline
- [x] Kubernetes in a local kind cluster (plain manifests, Kustomize)
- [ ] Kubernetes on Azure (AKS)
- [ ] Terraform (Azure AKS + Managed PostgreSQL)
- [ ] Full CI/CD pipeline (auto-deploy on push)
- [ ] Monitoring (Prometheus · Grafana · Loki)

### Repository Structure

```text
OpsDesk/
  backend/
    src/main/java/com/mark/opsdesk/
    src/main/resources/db/migration/
    src/test/java/com/mark/opsdesk/
    Dockerfile
    pom.xml
  frontend/
    src/
    public/
    Dockerfile
    package.json
    vite.config.ts
  frontend-angular/
    src/
    public/
    Dockerfile
    package.json
    angular.json
  e2e/
    tests/
    playwright.config.ts
  k8s/
    base/
    overlays/react/
    overlays/angular/
    ingress-controller/
    kind-config.yaml
    smoke-test.sh
  docs/
  .github/workflows/
    ci.yml
    release.yml
  start.sh
  docker-compose.yml
  docker-compose.prod.yml
  .env.example
  PROJECT_RULES.md
  README.md
```

## Local Development Setup

Prerequisites:

- Java 21
- Node.js 24 (24.15 or newer, required by the Angular CLI)
- PostgreSQL for local backend development
- Docker if you want to run Testcontainers-based integration tests or the full Compose stack

Backend:

```bash
cd backend
./mvnw spring-boot:run
```

On Windows, use:

```powershell
cd backend
.\mvnw.cmd spring-boot:run
```

The default backend configuration reads PostgreSQL connection settings from environment variables and falls back to `jdbc:postgresql://localhost:5433/opsdesk` with username/password `opsdesk`. The `dev` profile uses `jdbc:postgresql://localhost:5432/opsdesk`.

`OPS_DESK_JWT_SECRET` is required and must be at least 32 characters; the backend refuses to start without it. The `dev` profile ships a local-only fallback, so for day-to-day development run with `--spring.profiles.active=dev` (for example `./mvnw spring-boot:run -Dspring-boot.run.profiles=dev`) or export the variable yourself.

Useful backend environment variables:

- `SPRING_DATASOURCE_URL`
- `SPRING_DATASOURCE_USERNAME`
- `SPRING_DATASOURCE_PASSWORD`
- `OPS_DESK_JWT_SECRET`
- `OPS_DESK_ACCESS_TOKEN_TTL` - access token lifetime, default `PT15M`
- `OPS_DESK_REFRESH_TOKEN_TTL` - refresh token lifetime, default `P7D`
- `OPS_DESK_REFRESH_COOKIE_SECURE` - `Secure` flag of the refresh cookie, default `true`; `false` in the `dev` profile
- `OPS_DESK_DEMO_DATA_ENABLED`
- `OPS_DESK_MCP_ENABLED`
- `OPS_DESK_MCP_WRITE_ENABLED`
- `OPS_DESK_MCP_TOKEN_DEFAULT_TTL` - MCP token lifetime if none is chosen, default `P30D`
- `OPS_DESK_MCP_TOKEN_MAX_TTL` - longest lifetime a user can choose, default `P90D`; both must be whole days

React frontend, at `http://localhost:5173`:

```bash
cd frontend
npm ci
npm run dev
```

Angular frontend, at `http://localhost:4200`:

```bash
cd frontend-angular
npm ci
npm start
```

Both dev servers proxy `/api` requests to `http://localhost:8080`.

## Docker Setup

`./start.sh compose` builds and starts the stack with the saved frontend; `./start.sh react` and `./start.sh angular` name it. The stack consists of:

- PostgreSQL database
- Backend API on `http://localhost:8080`
- The chosen frontend on `http://localhost:3000` by default

Switching replaces only the frontend container; the database volume is kept. The new image is built first, so a failed build leaves the running frontend in place.

**How the choice works.** `frontend` has the Compose profile `react` and `frontend-angular` has `angular`. The script saves the choice as `COMPOSE_PROFILES` in the untracked `.env` file, which Compose reads as well, so ordinary commands such as `docker compose up --build`, `docker compose logs`, or `docker compose down` then work with the same frontend. Until a frontend is chosen, every Compose command stops with a hint instead of silently starting without one. To skip the script, set the variable yourself:

```bash
COMPOSE_PROFILES=angular docker compose up --build
```

The `--profile` flag alone is not enough, and a misspelled profile name starts the stack without a frontend.

Copy `.env.example` to `.env` if you want to override the default Docker Compose values.

Supported Compose variables from `.env.example`:

- `COMPOSE_PROFILES` - `react` or `angular`, normally set by `start.sh`
- `POSTGRES_DB`
- `POSTGRES_USER`
- `POSTGRES_PASSWORD`
- `OPS_DESK_JWT_SECRET`
- `OPS_DESK_ACCESS_TOKEN_TTL`
- `OPS_DESK_REFRESH_TOKEN_TTL`
- `OPS_DESK_REFRESH_COOKIE_SECURE` (defaults to `false` here, because the local stack uses plain HTTP)
- `OPS_DESK_MCP_TOKEN_DEFAULT_TTL`
- `OPS_DESK_MCP_TOKEN_MAX_TTL`
- `FRONTEND_PORT` - shared by both frontends

The frontend container proxies `/api` to the backend container. Docker Compose enables demo data with `OPS_DESK_DEMO_DATA_ENABLED=true`.

## Kubernetes Setup

`./start.sh k8s react` or `./start.sh k8s angular` starts OpsDesk in a local [kind](https://kind.sigs.k8s.io) cluster at `http://localhost`. Port 80 must be free. The cluster runs Kubernetes 1.35, so use kubectl 1.34 to 1.36.

The script:

1. builds the backend and frontend images locally,
2. creates the cluster `opsdesk` if it does not exist,
3. creates `k8s/base/secret.env` with random values if it does not exist,
4. loads the images into the cluster, without a registry,
5. applies the manifests and waits until everything is ready.

**Manifests.** `k8s/base` contains everything except the choice of the frontend. The overlays `react` and `angular` differ only in the frontend image. Settings such as `OPS_DESK_MCP_WRITE_ENABLED` are in `k8s/base/kustomization.yaml`; the `.env` file applies to Compose only.

**Secrets.** `secret.env` is not under version control; `secret.env.example` shows its format. Keep the file as long as the cluster exists: PostgreSQL keeps the password its volume was created with.

**One backend replica.** MCP sessions are kept in memory, so a second pod would not know them. For the same reason MCP clients have to open a new session after the backend restarts, which every `./start.sh k8s` causes.

**Do not run both stacks at once.** Browsers share cookies between all ports of `localhost`, so signing in to one stack ends the session in the other.

Useful commands:

```bash
kubectl --context kind-opsdesk -n opsdesk get pods
kubectl --context kind-opsdesk -n opsdesk logs deployment/backend
./k8s/smoke-test.sh react                 # check the running cluster
docker stop opsdesk-control-plane         # stop, keep the data
kind delete cluster --name opsdesk        # delete the cluster and its data
```

## Deployment Preparation

Deployment preparation notes are documented in [docs/deployment.md](docs/deployment.md). The repository includes `docker-compose.prod.yml` as a minimal production-like reference for a single Docker host, but OpsDesk is not currently deployed by this repository. The Kubernetes manifests are meant for local use only: plain HTTP and demo users.

For production-like runs, provide secrets such as `POSTGRES_PASSWORD` and `OPS_DESK_JWT_SECRET` through the deployment environment or an untracked env file. Do not commit real secrets, registry credentials, or cloud credentials.

## Example Demo Users

⚠️ Demo credentials only. Created when OPS_DESK_DEMO_DATA_ENABLED=true

Demo users are created by `DemoDataInitializer` when demo data is enabled.

| Username | Password | Role |
| --- | --- | --- |
| `admin` | `admin12345` | `ADMIN` |
| `agent` | `agent12345` | `AGENT` |
| `requester` | `requester12345` | `REQUESTER` |
| `otherrequester` | `otherrequester12345` | `REQUESTER` |

## API Overview

The API uses `/api` as its main prefix. Authenticated requests should send the JWT as a bearer token.

| Method | Endpoint | Notes |
| --- | --- | --- |
| `POST` | `/api/auth/login` | Login and receive a JWT plus current user data. Sets the refresh cookie. |
| `POST` | `/api/auth/refresh` | Exchange the refresh cookie for a new JWT and a new refresh cookie. |
| `POST` | `/api/auth/logout` | Revoke the session on the server and clear the cookie. |
| `GET` | `/api/me` | Return the authenticated user. |
| `GET` | `/api/users` | Admin-only user list. |
| `GET` | `/api/users/assignable` | Users a ticket can be assigned to. Admins and agents only. |
| `POST` | `/api/users` | Create users. The first user must be an admin; later user creation requires admin authorization. |
| `POST` | `/api/tickets` | Create a ticket. Agents are not allowed to create requester tickets. |
| `GET` | `/api/tickets` | Paginated ticket list with optional `status` and `priority` filters. Requesters only see their own tickets. |
| `GET` | `/api/tickets/{id}` | Ticket detail with requester ownership checks. |
| `PATCH` | `/api/tickets/{id}/status` | Admin/agent status update. |
| `PATCH` | `/api/tickets/{id}/priority` | Admin/agent priority update. |
| `PATCH` | `/api/tickets/{id}/assignee` | Admin/agent assignee update. |
| `GET` | `/api/tickets/{id}/comments` | List comments visible to the current user. |
| `POST` | `/api/tickets/{id}/comments` | Add a comment visible to the current user. |
| `GET` | `/api/tickets/{id}/audit` | List audit entries visible to the current user. |
| `GET` | `/actuator/health` | Public health endpoint. |
| `GET` | `/actuator/health/liveness` | Public liveness probe. Does not check the database. |
| `GET` | `/actuator/health/readiness` | Public readiness probe. Checks the database. |
| `GET` | `/actuator/info` | Public info endpoint. |
| `GET` | `/api/mcp-tokens` | Own MCP tokens, without the token or its hash. |
| `POST` | `/api/mcp-tokens` | Create an MCP token. The full value is returned only here. |
| `DELETE` | `/api/mcp-tokens/{id}` | Revoke an own MCP token. Foreign ones answer `404`. |

### Sessions

- The access token is a JWT valid for 15 minutes. The frontend keeps it in memory only.
- The refresh token is a random opaque string valid for 7 days, sent as an `HttpOnly`, `SameSite=Strict`, `Secure` cookie limited to `/api/auth`. The database stores only its SHA-256 hash.
- Every refresh replaces the token. Using an old one again revokes the whole login and requires signing in again.
- `refresh` and `logout` require an `X-Requested-With` header as a CSRF defence; without it they answer `403`.
- After logout, an access token that was already issued stays valid until it expires.

Ticket statuses: `OPEN`, `IN_PROGRESS`, `RESOLVED`, `CLOSED`.

Ticket priorities: `LOW`, `MEDIUM`, `HIGH`, `URGENT`.

## MCP Server

The backend includes a [Model Context Protocol](https://modelcontextprotocol.io) server, so an AI assistant can work with tickets. It uses the Streamable HTTP transport at `http://localhost:8080/mcp`, or `http://localhost/mcp` in Kubernetes, and goes through the same services, access rules, and audit trail as the REST API: the assistant sees and changes only what the signed-in user may.

| Tool | Available | Purpose |
| --- | --- | --- |
| `search_tickets` | always | Paginated list with optional `status` and `priority` filters. |
| `get_ticket` | always | One ticket with its comments and audit trail. |
| `list_assignable_users` | always | Users a ticket can be assigned to. Admins and agents only. |
| `create_ticket` | write mode | Create a ticket. Agents are not allowed to. |
| `add_comment` | write mode | Comment on a visible ticket. |
| `update_ticket` | write mode | Change status, priority, and assignee in one all-or-nothing call. Admins and agents only. |

**Enable it.** The read-only tools are on by default; `OPS_DESK_MCP_ENABLED=false` turns the server off. To register the write tools, start the backend with `OPS_DESK_MCP_WRITE_ENABLED=true` (property `opsdesk.mcp.write-enabled`). Docker Compose passes this variable through; for Kubernetes change it in `k8s/base/kustomization.yaml`.

**Create a token.** Sign in to the web interface, open **MCP tokens**, and choose a name, permissions, and a lifetime (30 days by default, 90 at most). The full token starts with `opsdesk_mcp_` and is shown once, right after creation: copy it into the `OPSDESK_TOKEN` environment variable of the client.

- A token works only on `/mcp`. The REST API answers `401` to it, so it cannot be used to create further tokens.
- `READ` tokens can call only the read-only tools. `WRITE` tokens can also change data, but only if the server runs with `OPS_DESK_MCP_WRITE_ENABLED=true`. With that flag on, clients with a `READ` token still see the write tools in the list; calling them returns an error.
- A token never has more rights than its owner. The owner's role is read from the database on every request, and the audit trail names the owner.
- The database stores only the SHA-256 hash, so a lost token cannot be recovered. Create a new one instead.

An ordinary access JWT is accepted on `/mcp` too, which is handy for a quick manual test, but it expires after 15 minutes.

**Configure the client.** Example `.mcp.json` for Claude Code; other clients need the same URL and header:

```json
{
  "mcpServers": {
    "opsdesk": {
      "type": "http",
      "url": "http://localhost:8080/mcp",
      "headers": {
        "Authorization": "Bearer ${OPSDESK_TOKEN}"
      }
    }
  }
}
```

Do not commit a real token.

**Revoke a token.** Press **Revoke** next to it on the same page. Revocation and expiry apply from the next request on, including in MCP sessions that are already open; the client then gets `401`.

## Test Execution Commands

Backend tests:

```bash
cd backend
./mvnw test
```

On Windows:

```powershell
cd backend
.\mvnw.cmd test
```

The backend integration tests use Testcontainers with PostgreSQL, so Docker must be available for the integration test container.

Frontend tests, build and lint, with the same commands in `frontend/` and `frontend-angular/`:

```bash
cd frontend
npm ci
npm test
npm run build
npm run lint
```

End-to-end tests run against whichever frontend is started. They need demo data, which `start.sh` enables, and leave a few tickets behind:

```bash
./start.sh angular
cd e2e
npm ci
npx playwright install chromium
npm test
```

Set `BASE_URL` if the frontend is not at `http://localhost:3000`, for example `BASE_URL=http://localhost npm test` for Kubernetes.

## CI/CD

GitHub Actions is configured in .github/workflows/ci.yml and runs on push and pull_request.

- Backend tests: Java 21 (Temurin) with cached Maven dependencies runs `./mvnw -B test`. Testcontainers starts PostgreSQL.
- Frontend checks: lint, tests, and build on Node.js 24, once for React and once for Angular.
- End-to-end tests: start the stack with `./start.sh react` and `./start.sh angular` and run the same Playwright suite against each.
- Kubernetes smoke test: start a kind cluster with `./start.sh k8s react` and `./start.sh k8s angular` and check each with `k8s/smoke-test.sh`: login, session, tickets, `/mcp`, and data after a PostgreSQL restart.
- Docker build: builds the backend image and both frontend images without publishing them.

A separate .github/workflows/release.yml publishes Docker images on every push to main (or manually via workflow_dispatch). It builds and pushes three images to GitHub Container Registry: `ghcr.io/<owner>/opsdesk-backend`, `ghcr.io/<owner>/opsdesk-frontend` (React), and `ghcr.io/<owner>/opsdesk-frontend-angular`, tagging each image with the commit SHA (sha-<short-sha>) as well as a floating latest tag. Build layers are cached per image via GitHub Actions cache (type=gha) to keep subsequent builds fast.






# SuDu AI Production Order Dashboard

A small full-stack production-order dashboard for manufacturing teams. Managers can review the schedule, create orders, and move work from Pending to In Progress to Completed.

## Run locally

Requirements: Node.js 20.19+ or 22.12+ and npm.

```sh
npm install
```

Create your local environment file with `Copy-Item .env.example .env` in Windows PowerShell (or `cp .env.example .env` on macOS/Linux), then edit it and replace the example password and JWT secret before using the app beyond a local demo. The JWT secret must be at least 32 characters.

For local demonstrations, the login page displays the optional `VITE_DEMO_USERNAME` and `VITE_DEMO_PASSWORD` values from `.env` and offers a button to fill them in. Set these to match `AUTH_USERNAME` and `AUTH_PASSWORD`. These `VITE_` values are intentionally public in the development browser; do not set demo credentials in production or use them for real accounts. The demo box is only shown by the Vite development server.

```sh
npm run dev
```

Open the Vite URL printed in the terminal (normally `http://localhost:5173`). The Express API runs on `http://localhost:3000`; Vite proxies `/api` requests to it. SQLite creates `data/orders.sqlite` automatically on first server start.

```sh
npm test       # API unit/integration tests
npm run build  # production frontend bundle
npm start      # start the API
```

The API listens on port 3000 by default. Set `PORT` to change it and `DB_PATH` to choose another SQLite file. The frontend build is written to `dist/`; the API is currently developed and deployed separately from that static bundle.

## Technical choices

- **Vue 3 + Vite** provides a responsive single-page interface with fast local development.
- **Pinia** is the shared source of truth for fetched orders, loading and error state, and create/update actions.
- **Express 5** provides a small REST API and centralized HTTP error handling.
- **SQLite with better-sqlite3** gives durable local persistence with no separate database service. The database enforces core quantity and status constraints, while the API validates user-facing inputs.
- **Jest + Supertest** exercise the API over HTTP using an isolated in-memory SQLite database.

## Architecture

```text
Browser (Vue 3 + Pinia, HttpOnly session cookie)
        │  /api/auth and /api/orders (JSON)
        ▼
Express API (login, JWT verification, validation, order routes)
        │
        ▼
SQLite (orders table, due-date index)
```

The API factory receives its database connection, keeping HTTP behavior testable without opening the production database. The production process initializes the schema before listening.

## Authentication

The order endpoints require a valid JWT in the `sudu_auth` HttpOnly, SameSite=Strict cookie. Sign in through the dashboard using `AUTH_USERNAME` and `AUTH_PASSWORD` from `.env`. Tokens expire after eight hours; the login endpoint is rate-limited to 10 attempts per 15 minutes. In production (`NODE_ENV=production`), the cookie is also marked Secure, so the app must be served over HTTPS. This starter uses one configured operator account rather than a user database or registration flow. Keep `.env` out of source control, use a unique long random `JWT_SECRET`, and rotate credentials if exposed.

## Appearance

Use the sun button in the header to switch between light and dark themes. The choice is saved in browser local storage and applies to both the dashboard and login screen. Theme colors transition smoothly, and order results fade when switching status tabs. Animations respect the system reduced-motion preference.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/login` | Validate configured credentials and set an HttpOnly JWT cookie |
| `GET` | `/api/auth/session` | Check the current authenticated session |
| `POST` | `/api/auth/logout` | Clear the session cookie |
| `GET` | `/api/orders` | List orders sorted by due date |
| `POST` | `/api/orders` | Create an order from `productName`, positive integer `quantity`, and valid `dueDate` (`YYYY-MM-DD`) |
| `PATCH` | `/api/orders/:id` | Set status to `Pending`, `In Progress`, or `Completed` |

Validation errors return `400` with an `error` message; an unknown order returns `404`. Order objects use `id`, `productName`, `quantity`, `status`, and `dueDate`, along with `priorityScore`, `priorityBand`, and `priorityReasons`.

## Priority scoring

The dashboard currently uses an explainable heuristic rather than a trained ML model. For active orders, the score is `70% urgency + 30% quantity`, rounded to an integer from 0 to 100. Urgency rises linearly over the 14 days before the due date and is 100 for orders due today or overdue. Quantity uses a logarithmic scale with 1,000 units as the initial reference point, capped at 100. Scores of 80+ are Urgent, 60–79 are High, and lower scores are Normal. Completed orders have no score. The API recalculates scores when it returns orders, so urgency changes as the current date advances; the dashboard sorts active orders by score and shows the reasons.

The quantity reference and weights are starter assumptions, not learned production data. Tune them with manufacturing managers and product-specific order history before using the score to drive operational decisions. Later, historical completion data, capacity, and material availability could support a model that predicts late-order risk.

## Order filters

The order table has status tabs for All orders, In progress, Pending, and Completed, each with a live count. Search by product name or order ID and narrow results by priority. Filters are applied to the orders currently loaded in the dashboard and can be reset with **Clear filters**.

## Tests

`npm test` runs Jest and Supertest against a fresh in-memory SQLite database per test. The tests cover login, cookie attributes, unauthorized access, login rate limiting, malformed and oversized request bodies, database failures, successful creation and default status, validation, status updates, and priority scoring. This verifies request validation, HTTP status codes, and persistence-facing behavior together without depending on a local database file.

API validation failures return actionable `400` responses, malformed JSON returns `400`, oversized bodies return `413`, and login throttling returns `429`. Unexpected server failures are logged on the API process while clients receive a generic `500` response. The frontend displays API errors, handles non-JSON responses, and gives a connection-specific message when the API cannot be reached.

## Scalability and next steps

This starter keeps the data model and API boundary deliberately small. The due-date index supports the current schedule view, and the API/database separation makes the persistence layer replaceable. To handle thousands or more orders, add pagination and server-side filtering/sorting, avoid returning the entire order history, monitor query plans, and introduce connection pooling with PostgreSQL when concurrent writes or multiple API instances make SQLite a bottleneck. Add caching only for read patterns where freshness requirements allow it.

For a distributed deployment, extract order management behind a versioned Order Service API, backed by a managed relational database. Deploy stateless API instances behind a load balancer, centralize authentication and authorization, and publish order lifecycle events through a message broker so inventory, scheduling, and reporting services can react asynchronously. Add observability, database migrations, backups, and idempotent retry handling before scaling those integrations.

## Assumptions and future improvements

- An order starts as `Pending`; production teams can advance it to `In Progress` and then `Completed`. Completed orders are terminal in this UI.
- Quantities are positive whole units, and due dates are entered as calendar dates.
- Authentication uses one operator account configured through environment variables; there is no user registration, role-based authorization, or multi-user account management.
- The current priority score is a transparent heuristic, not a trained AI model.
- Production hardening should add role-based authorization, pagination, audit history, database migrations, frontend tests, and deployment-specific configuration.

## Business value

The Production Order Dashboard supports SuDu AI’s goal of automating 80% of routine operations by replacing scattered manual status checks and schedule updates with one shared, up-to-date view. Manufacturing managers can quickly see what is waiting, what is underway, and when each job is due, then create or advance an order in a few steps. That reduces repetitive coordination and helps teams focus their attention on exceptions and production decisions rather than routine tracking.

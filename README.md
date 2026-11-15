# StockFlow · Inventory Management System

Full-stack web application for managing products, suppliers, stock levels and sales of a small business.
Built for the **UDE5007CM Web Development** coursework.

| Layer      | Technology                                                                 |
|------------|----------------------------------------------------------------------------|
| Frontend   | HTML5, Bootstrap 5.3, vanilla JavaScript (fetch API), Chart.js            |
| Backend    | Node.js 20, Express 4, REST API                                            |
| Database   | PostgreSQL 16 (7 related tables, 3NF), `pg` with parameterised queries    |
| Security   | bcrypt password hashing, JWT bearer auth, role-based access, helmet, CORS, rate limiting, express-validator |
| Tests      | Jest + Supertest (54 API tests)                                            |
| Deployment | Docker / Docker Compose, Render (blueprint in `render.yaml`)              |

## Features

- **Authentication** – registration, secure login, password change. First registered account becomes `admin`, later ones `staff`.
- **Products** – full CRUD, search, filter by category/supplier, sorting, pagination, image URL, low-stock flag.
- **Categories & suppliers** – CRUD (suppliers editable by admins only).
- **Stock movements** – IN / OUT / ADJUST with an append-only audit log; every change is attributed to a user.
- **Sales** – multi-item point-of-sale screen; each sale is one database transaction that checks stock, writes lines and logs OUT movements.
- **Reports & dashboard** – KPIs, 30-day revenue chart, units by category, top products, reorder list, CSV export.
- **User administration** – admins change roles, deactivate or delete accounts.
- **Responsive UI** – sidebar collapses to an off-canvas menu, tables turn into cards on phones.

## Quick start (Docker, recommended)

Requires only [Docker Desktop](https://www.docker.com/products/docker-desktop/).

```bash
git clone https://github.com/carddvro/stockflow-inventory-management.git
cd stockflow-inventory-management
docker compose up --build
```

Open **http://localhost:3000**. On the first start the application creates all tables and loads demo data automatically.

| Demo account            | Password       | Role  |
|-------------------------|----------------|-------|
| `admin@stockflow.local` | `Password123!` | admin |
| `staff@stockflow.local` | `Password123!` | staff |

Stop with `Ctrl+C`; remove containers and data with `docker compose down -v`.

## Run without Docker

1. Install Node.js 20+ and PostgreSQL 14+, create an empty database.
2. `npm install`
3. `cp .env.example .env` and set `DATABASE_URL` (and a real `JWT_SECRET`).
4. `npm run db:setup` – creates the schema and demo data (`npm run db:setup:fresh` wipes and rebuilds).
5. `npm run dev` (auto-reload) or `npm start`, then open http://localhost:3000.

Full details: [docs/INSTALL.md](docs/INSTALL.md).

## Tests

```bash
npm test
```

The suite rebuilds the schema in the database from `DATABASE_URL` (or `TEST_DATABASE_URL` if set) and runs 54 integration tests covering authentication, CRUD, stock, sales transactions, reports and security controls. See [docs/TEST_PLAN.md](docs/TEST_PLAN.md).

## Documentation

| Document | Purpose |
|----------|---------|
| [docs/INSTALL.md](docs/INSTALL.md) | Installation guide (Docker, manual, Render deployment) |
| [docs/API.md](docs/API.md) | REST API reference with request/response examples |
| [docs/USER_GUIDE.md](docs/USER_GUIDE.md) | End-user guide with screenshots placeholders |
| [docs/DATABASE.md](docs/DATABASE.md) | ER diagram, schema, normalisation notes |
| [docs/TEST_PLAN.md](docs/TEST_PLAN.md) | Test plan, test cases and results |
| [docs/REPORT_DRAFT.md](docs/REPORT_DRAFT.md) | Outline and notes for the technical report (8 required sections) |
| [docs/VIVA_NOTES.md](docs/VIVA_NOTES.md) | Networking / security talking points for the demonstration |

## Project structure

```
.
├── db/                 schema.sql, seed.sql, setup.js (migration + seed script)
├── src/
│   ├── app.js          Express app: security middleware, routes, static files, errors
│   ├── server.js       entry point: DB check, optional auto-migrate, listen
│   ├── config/         environment configuration
│   ├── db/pool.js      PostgreSQL pool, query() and withTransaction()
│   ├── middleware/     authenticate / authorize, validate, error handler
│   ├── routes/         URL + validation rules per resource
│   ├── controllers/    HTTP layer (req/res)
│   ├── services/       business logic and SQL
│   └── utils/          ApiError, asyncHandler, pagination
├── public/             frontend (HTML pages, css/, js/, img/)
├── tests/              Jest + Supertest API tests
├── docs/               documentation
├── Dockerfile, docker-compose.yml, render.yaml
└── .env.example
```

## Environment variables

| Variable         | Description                                               | Example |
|------------------|-----------------------------------------------------------|---------|
| `PORT`           | HTTP port                                                 | `3000` |
| `NODE_ENV`       | `development` / `production` / `test`                     | `production` |
| `DATABASE_URL`   | PostgreSQL connection string                              | `postgres://user:pass@host:5432/db` |
| `DB_SSL`         | `true` when the database requires TLS (Render)            | `true` |
| `AUTO_MIGRATE`   | create schema + demo data on first start if tables absent | `true` |
| `JWT_SECRET`     | secret used to sign tokens (long random string)           | – |
| `JWT_EXPIRES_IN` | token lifetime                                            | `8h` |
| `CORS_ORIGINS`   | extra allowed origins, comma separated (optional)         | `https://app.example.com` |

## Licence

MIT – see `package.json`.

# Magentov2: Magento 2 + two React frontends

A hybrid headless setup: **Magento 2** is the single backend, and two React apps sit in front of it.

| App | Folder | Stack | Talks to Magento through | URL (local) |
| --- | --- | --- | --- | --- |
| Magento 2 backend | `backend/` | Magento Open Source 2.4.8, PHP 8.3, MySQL 8.4, OpenSearch 3, Valkey (Redis), RabbitMQ, Varnish, nginx (Docker) | — | http://localhost:8080 |
| Customer storefront | `apps/storefront/` | Next.js 16 App Router, Tailwind 4, server components and server actions | GraphQL (`/graphql`), read queries sent as cacheable GET | http://localhost:3000 |
| ERP / admin portal | `apps/erp-admin/` | React 19 + Vite 8, Ant Design 6, TanStack Query, Axios | REST (`/rest/V1/...`) **via the BFF** | http://localhost:5173 |
| ERP BFF (security proxy) | `apps/erp-bff/` | Node 22 + Express 5 | REST with the admin token kept server-side | http://localhost:4000 |

Shared code lives in `packages/`: `shared-types` (Product, Order, Customer, …), `shared-utils` (money/date formatting, REST search-criteria builder, validators) and `ui-kit` (Price, StockBadge, EmptyState).

## Architecture

```text
 Customer browser                         Staff browser
        |                                       |
        v                                       v
 apps/storefront (Next.js, SSR/ISR)       apps/erp-admin (Vite SPA)
        |  GraphQL GET (cached)                 |  /bff/* + HttpOnly session cookie
        |  GraphQL POST (cart, login)           v
        |                                 apps/erp-bff (Express)
        |                                       |  REST + admin Bearer token (server-side only)
        v                                       v
 +-------------------------------------------------------------+
 |  Varnish :8080  ->  nginx :8081  ->  PHP-FPM (Magento 2.4.8)|   backend/ (Docker Compose)
 |  MySQL 8.4 | OpenSearch 3 | Valkey | RabbitMQ | cron         |
 +-------------------------------------------------------------+
```

## Folder layout

```text
Magentov2/
├── backend/                       Magento 2 Docker stack
│   ├── docker-compose.yml         php, nginx, varnish, db, opensearch, valkey, rabbitmq, cron
│   ├── .env.example               versions, ports, admin user, passwords (copy to .env)
│   ├── auth.json.example          repo.magento.com access keys (copy to auth.json)
│   ├── bin/setup                  one-shot install (download, setup:install, Varnish, reindex)
│   ├── bin/magento, bin/composer, bin/cli   run commands inside the PHP container
│   ├── docker/php/                PHP 8.3-FPM image with Magento's extensions
│   ├── docker/nginx/              nginx config: CORS allow-list + API rate limit + Magento routing
│   ├── docker/varnish/            starter VCL (replaced by Magento's generated VCL on setup)
│   ├── modules/Magentov2/Headless custom module (GraphQL depth/complexity limits)
│   └── src/                       Magento code, downloaded by bin/setup (git-ignored)
├── apps/
│   ├── storefront/                Next.js customer store
│   │   ├── app/                   pages: home, category, product, search, cart, account, login
│   │   ├── app/actions/           server actions: add to cart, update cart, login, register, logout
│   │   ├── components/            Header, ProductCard, ProductGrid, AddToCartButton
│   │   └── lib/graphql/           GraphQL client (GET for queries, POST for mutations) + documents
│   ├── erp-admin/                 Vite ERP portal
│   │   └── src/
│   │       ├── pages/             Login, Dashboard, Products, Inventory, Orders, Customers
│   │       ├── components/        AppLayout, RequireAuth
│   │       └── services/rest/     Axios services for products, inventory, orders, customers
│   └── erp-bff/src/server.ts      login, sessions, allow-listed REST proxy
├── packages/
│   ├── shared-types/
│   ├── shared-utils/
│   └── ui-kit/
├── package.json                   npm workspaces + Turborepo scripts
└── turbo.json
```

## Getting started

Requirements: Docker with Compose v2 (give Docker at least 6 GB of memory), Node.js 22+, npm 10+.

### 1. Magento backend

```bash
cd Magentov2/backend
cp .env.example .env          # change MAGENTO_ADMIN_PASSWORD and other passwords
cp auth.json.example auth.json
# put your repo.magento.com keys in auth.json (see "What you need to supply")
bin/setup
```

`bin/setup` builds the PHP image, starts the services, downloads Magento with Composer into `backend/src`, runs `setup:install`, enables the custom module, switches the full-page cache to Varnish, generates the Varnish VCL, reindexes and starts nginx, Varnish and cron. It can be re-run safely.

To install without Adobe keys, set `MAGENTO_DISTRIBUTION=mageos` in `.env` to install [Mage-OS](https://mage-os.org) (an open-source, Magento-compatible distribution) from `repo.mage-os.org`.

Day-to-day: `docker compose up -d` / `docker compose down` in `backend/`, and `bin/magento <command>` for Magento CLI.

### 2. React apps

```bash
cd Magentov2
npm install
cp apps/storefront/.env.example apps/storefront/.env.local
cp apps/erp-bff/.env.example apps/erp-bff/.env
npm run dev                   # storefront :3000, ERP :5173, BFF :4000
```

Or one at a time: `npm run dev:storefront`, `npm run dev:erp`. Production builds: `npm run build`.

Log in to the ERP with a Magento admin user. What each user can do follows their Magento admin role (System > Permissions > User Roles), so create limited roles for warehouse or support staff.

## Tests

Two Playwright suites live in `e2e/`.

| Suite | Command | Backend | Browser | What it covers |
| --- | --- | --- | --- | --- |
| UI tests | `npm run test:e2e` | `e2e/mock-magento` (in-memory stand-in, no Docker) | Chromium, with a video and screenshot per test | 8 storefront and 7 ERP click-through tests |
| Real-backend checks | `npm run test:real -w @magentov2/e2e` | A real Magento or Mage-OS you point it at | None (HTTP only) | The storefront's GraphQL documents, rendered pages, and every ERP BFF endpoint |

UI tests: run `npx playwright install chromium` once, then `npm run test:e2e`. Videos and screenshots land in `e2e/test-results/`, the HTML report in `e2e/playwright-report/`. GitHub Actions runs them on every pull request and uploads both as artifacts.

Real-backend checks, after `backend/bin/setup`:

```bash
cd Magentov2/e2e
MAGENTO_URL=http://localhost:8080 MAGENTO_ADMIN_PASSWORD=your-admin-password npm run seed:real   # sample catalog, customer, order
MAGENTO_URL=http://localhost:8080 MAGENTO_ADMIN_PASSWORD=your-admin-password npm run test:real
```

They change data (prices, stock, new orders), so run them on a development store only.

## What you need to supply

- **repo.magento.com access keys** (only for `MAGENTO_DISTRIBUTION=magento`): sign in at https://commercemarketplace.adobe.com/ with a free Adobe account, open *My Profile > Access Keys*, create a key, and put the public key as `username` and the private key as `password` in `backend/auth.json`. This file is git-ignored; never commit it.
- **Passwords** in `backend/.env` (admin, MySQL, RabbitMQ). Also git-ignored.
- For production: real domains (`shop.` and `erp.`), HTTPS, `COOKIE_SECURE=true` for the BFF, admin 2FA left on, and a shared session store for the BFF (Valkey/Redis) if you run more than one instance.

## Security notes

- The ERP never holds a Magento token in the browser. The BFF stores it in a server-side session and gives the browser an HttpOnly, SameSite=Strict cookie. It also requires a custom `X-Requested-With` header on writes (CSRF), rate-limits logins, can restrict by IP (`ERP_ALLOWED_IPS`) and only proxies an allow-list of endpoints.
- The storefront keeps the customer token and cart id in HttpOnly cookies set by server actions.
- nginx only allows browser CORS from `MAGENTO_CORS_ORIGINS_REGEX` and rate-limits `/graphql` and `/rest`.
- `Magentov2_Headless` lowers the GraphQL query depth (15) and complexity (250) limits.
- `MAGENTO_DISABLE_2FA=1` is for local development only. With 2FA on, `POST /rest/V1/integration/admin/token` needs a 2FA step, so production ERP logins need either Magento's 2FA API flow or an Integration token held by the BFF.

## Roadmap status

This branch is the foundation (Phase 1 of the plan, plus working first versions of Phases 2 and 3).

- Phase 1, backend: Docker stack, install script, Varnish, RabbitMQ, CORS and rate limits, GraphQL limits. Still to configure in Magento admin: MSI sources, taxes, shipping and payment methods.
- Phase 2, ERP: login via BFF, dashboard, product list/edit, bulk JSON update through RabbitMQ, MSI stock editing, orders with invoice/ship/refund, customer search. Still to build: CSV import, order filters beyond state, analytics.
- Phase 3, storefront: home, category, product (ISR), search, cart (guest and customer, with merge), login/register, account with orders. Still to build: checkout (shipping, payment, `placeOrder`).
- Phase 4: CDN, load tests, E2E tests, CI/CD and monitoring.

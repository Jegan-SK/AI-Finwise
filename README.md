# FINWISE Backend

API for the FINWISE "AI Financial Twin" app: account connection, bank
statement parsing, a unified financial twin snapshot, and a what-if
simulator that forks a user's finances into two projected futures.

## Stack

- **Node.js + Express** — REST API
- **JWT + bcryptjs** — auth (no external auth provider required)
- **JSON file store** (`src/data/db.json`) — zero-setup persistence for a
  demo/prototype. Swap `src/db.js` for a real database (Postgres, MongoDB,
  etc.) without touching route or service code — every route only calls
  `db.get()` / `db.save()`.
- **multer** — CSV statement upload handling

No native/compiled dependencies, so `npm install` works anywhere Node runs.

## Getting started

```bash
npm install
cp .env.example .env      # then edit JWT_SECRET to something random
npm start                 # or: npm run dev (auto-restart on change)
```

Server listens on `http://localhost:4000` by default.

## Architecture

```
server.js                  Express app, route mounting, error handling
src/
  db.js                    Minimal JSON-file datastore + id generator
  middleware/
    auth.js                JWT verification (requireAuth)
    errorHandler.js        404 + centralized error responses
  routes/
    auth.js                POST /register, /login
    accounts.js             GET /, POST /connect, DELETE /:type
    statements.js            POST /upload, GET /transactions
    twin.js                  GET /  (aggregated financial twin)
    simulate.js               POST /, GET /history
  services/
    mockProviders.js        Stand-ins for real Account Aggregator/Plaid APIs
    csvParser.js             CSV -> normalized transactions + categorization
    twinBuilder.js           accounts + transactions -> twin snapshot + insights
    simulator.js             twin + decision -> forked buy/don't-buy projection
```

The **twin builder** is the core aggregation point: it takes whatever mix of
connected mock accounts and/or uploaded transactions exists for a user and
produces one consistent snapshot (balance, income, expenses, savings, debt,
emergency fund runway, spending breakdown, and plain-language insights).
Uploaded transactions take precedence over mock account data when both are
present, since they represent real numbers.

The **simulator** takes that snapshot plus a proposed decision (amount +
time horizon) and projects two outcomes — spending now vs. not — including
a risk rating based on how far the emergency-fund runway drops.

## Auth

All endpoints except `/health`, `/api/auth/register`, and `/api/auth/login`
require a bearer token:

```
Authorization: Bearer <token>
```

## API reference

### `POST /api/auth/register`
Body: `{ name, email, password }` (password ≥ 8 chars)
Returns: `{ token, user }`

### `POST /api/auth/login`
Body: `{ email, password }`
Returns: `{ token, user }`

### `GET /api/accounts`
Returns connected sources for the current user + the list of supported types.

### `POST /api/accounts/connect`
Body: `{ type: "bank" | "card" | "invest" | "loan" }`
Simulates an Account Aggregator-style consent + fetch and stores a snapshot.
Returns: `{ type, provider, snapshot }`

### `DELETE /api/accounts/:type`
Disconnects a previously connected source.

### `POST /api/statements/upload`
`multipart/form-data`, file field name `statement`, a `.csv` with at least
`date`, `description`, `amount` columns (positive = income, negative =
expense). Replaces any previously uploaded transactions for the user.
Returns: `{ transactionCount, monthsCovered }`

### `GET /api/statements/transactions`
Raw parsed transactions for the current user.

### `GET /api/twin`
Returns `{ twin }` — the aggregated snapshot used everywhere else:
`balance, income, expenses, savings, debt, subscriptions, emergencyFund,
runwayMonths, savingsRate, breakdown[], insights[], dataSource`.

### `POST /api/simulate`
Body: `{ label, amount, months }`
Returns `{ simulation }` with a `result.outcomes.dontBuy` and
`result.outcomes.buy`, each with a projected balance, emergency runway, and
(for `buy`) a risk level (`low` / `medium` / `high`) and goal delay.

### `GET /api/simulate/history`
Past simulations for the current user, most recent first.

## Example flow

```bash
# 1. Register
curl -X POST localhost:4000/api/auth/register -H "Content-Type: application/json" \
  -d '{"name":"Asha","email":"asha@example.com","password":"password123"}'
# -> { "token": "...", "user": {...} }

TOKEN="<paste token>"

# 2. Connect a mock bank account
curl -X POST localhost:4000/api/accounts/connect -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" -d '{"type":"bank"}'

# 3. Or upload a real statement instead
curl -X POST localhost:4000/api/statements/upload -H "Authorization: Bearer $TOKEN" \
  -F "statement=@statement.csv"

# 4. Fetch the twin
curl localhost:4000/api/twin -H "Authorization: Bearer $TOKEN"

# 5. Run a what-if
curl -X POST localhost:4000/api/simulate -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"label":"Buy a laptop","amount":90000,"months":6}'
```

## Moving this toward production

- Replace `src/db.js` with a real database and add indexes on `userId`.
- Replace `src/services/mockProviders.js` with real integrations (e.g.
  India's Account Aggregator framework, or Plaid/Finicity elsewhere) behind
  an OAuth/consent flow — the route and service layer above it don't need
  to change shape.
- Add rate limiting and input validation (e.g. `zod` or `joi`) on all
  request bodies.
- Add refresh tokens / token revocation if sessions need to be long-lived.
- Stream large CSV uploads instead of buffering in memory, and consider a
  proper CSV parser (e.g. `csv-parse`) for quoted/escaped fields.

# Reading List: multi-user version

A full-stack Reading List application (Express 5, Mongoose, MongoDB, React). This version adds accounts, JSON Web Token authentication, ownership of books and an administrator role. Users register and log in, see and change only their own books, and share one list of authors that only an administrator may change or delete.

## Requirements

- Node.js (current LTS) and npm
- Docker (for MongoDB)

## Install and run

### 1. Database

From the repository root:

```bash
docker compose up -d
```

MongoDB 8 listens on `127.0.0.1:27017` and keeps its data in the `mongo-data` volume. `docker compose down` stops it and keeps the data (`docker compose down -v` would delete it).

### 2. Server (port 3000)

```bash
cd server
npm install
cp .env.example .env
```

Open `server/.env` and set the values (see the table below). Generate a strong secret for `JWT_SECRET` with Node's `crypto` module:

```bash
node -e "import('crypto').then(c => console.log(c.randomBytes(48).toString('hex')))"
```

The server refuses to start if `JWT_SECRET` is missing or shorter than 32 characters. Then create the demo data and start the server:

```bash
npm run seed
npm run seed-admin
npm start
```

| Variable | Meaning |
| --- | --- |
| `PORT` | Port of the API (3000) |
| `CLIENT_ORIGIN` | Origin allowed by CORS (`http://localhost:5173`) |
| `MONGODB_URI` | Connection string (`mongodb://127.0.0.1:27017/readinglist`) |
| `JWT_SECRET` | Secret used to sign tokens (at least 32 characters, never committed) |
| `JWT_EXPIRES_IN` | Lifetime of a token, for example `1h` |
| `SEED_PASSWORD` | Password of the users created by `npm run seed` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Account created (or replaced) by `npm run seed-admin` |

The environment file is loaded with Node's `--env-file` option (no `dotenv`).

### 3. Client (port 5173)

```bash
cd client
npm install
cp .env.example .env
npm run dev
```

`VITE_API_URL` in `client/.env` is the address of the API (`http://localhost:3000`). Open `http://localhost:5173`.

### Seeding and the administrator

- `npm run seed` empties the books, authors and users collections, then creates 3 users (`alice@example.com` and `bob@example.com` as normal users, `admin@example.com` as administrator), 6 authors and 10 books (5 for each normal user, 4 genres, 5 rated, 5 with tags). The password of these users is `SEED_PASSWORD`. It is safe to run again and again and it disconnects when it finishes.
- `npm run seed-admin` creates (or replaces) one administrator from `ADMIN_EMAIL` and `ADMIN_PASSWORD`, and exits with a clear message if the password is missing. Administrators can only be created this way, never through the API.
- Both scripts hash passwords with bcrypt.

## File organization

```
assignment11
 ├─ compose.yaml                 MongoDB
 ├─ server/
 │   ├─ models/                  Book.js, Author.js, User.js, toJSON.js (shared toJSON transform)
 │   ├─ middleware/              auth.js (requireAuth, requireRole), requestLogger.js, validateId.js
 │   ├─ server.js                routes and start-up
 │   ├─ seed.js, seed-admin.js
 │   └─ .env.example
 └─ client/
     └─ src/
         ├─ api/                 request.js (shared helper), auth.js, books.js, authors.js
         ├─ components/          AuthorsPanel, BookControls, BookForm, BookList, StatsPanel
         ├─ pages/               LoginPage.jsx, BooksPage.jsx
         ├─ AuthContext.jsx      the session (user, token, login, register, logout)
         ├─ useAuth.js           the context object and the useAuth hook
         ├─ ProtectedRoute.jsx   redirects visitors without a session
         ├─ App.jsx, main.jsx
         └─ constants.js
```

## Middleware order

The order in `server.js` is deliberate. From first to last:

1. **`requestLogger`**: first, so every request is logged (method, URL, status, duration) when its response finishes, even when a later middleware answers it. It never logs a body or an `Authorization` header.
2. **`cors`**: before `requireAuth`, because a browser sends the preflight `OPTIONS` request without a token and it must be answered.
3. **`express.json()`**: also before the routes, so every route receives a parsed body.
4. **Public routes** (`POST /api/auth/register`, `POST /api/auth/login`): registered before the `requireAuth` lines, so they work without a token.
5. **`requireAuth` on the prefixes** `/api/me`, `/api/books`, `/api/authors` and `/api/stats`: protecting a prefix means a route added later is protected automatically.
6. **`validateId`** on `/api/books/:id` and `/api/authors/:id`: after authentication, so a visitor without a token gets a `401` and learns nothing about how ids are checked.
7. **Resource routes**: `requireRole("admin")` is the first handler of `PATCH` and `DELETE /api/authors/:id`; it needs `req.user`, so it has to run after `requireAuth`.
8. **`404` fallback** for unknown `/api` routes, so the client always receives JSON.
9. **Error-handling middleware** (four parameters): last, so it catches everything passed with `next(err)`, including a database failure while `requireAuth` loads the user (that ends as a `500`, not as a `401`).

## Authorization rules

| Route | Rule |
| --- | --- |
| `POST /api/auth/register`, `POST /api/auth/login` | Public |
| `GET /api/me` | Authenticated |
| `/api/books` (list, one, create, replace, update, delete) | Authenticated and owner only |
| `GET /api/stats` | Authenticated, computed only from the caller's books |
| `GET /api/authors`, `GET /api/authors/:id`, `POST /api/authors` | Authenticated |
| `PATCH /api/authors/:id`, `DELETE /api/authors/:id` | Administrator only |

- `401`: no token, or a malformed, tampered or expired token, or a token whose user no longer exists (with `WWW-Authenticate: Bearer` and a generic message).
- `403`: a logged-in user whose role does not allow the action.
- `404`: a book that does not exist **or** belongs to another user; the client cannot tell the two apart.
- The owner of a book is set by the server from the token. An `owner` in a request body is ignored, and a `PUT` or `PATCH` cannot change it.
- Every book query (list, one, update, delete, counts, statistics) includes the owner.
- Deleting an author who still has books (of any user) is a `409`.

## Passwords and tokens

- Passwords are hashed with bcrypt (cost 12). Only the hash is stored (`passwordHash`), it is excluded from queries by default (`select: false`) and removed by the shared `toJSON` transform.
- A password must have at least 8 characters and at most **72 bytes**: bcrypt only uses the first 72 bytes of its input, so two long passwords with the same first 72 bytes would silently produce the same hash. The server counts bytes (`Buffer.byteLength`), not characters, and rejects longer passwords instead of truncating them.
- Tokens are signed with HS256. The payload holds only the user id (`sub`) and the `role`. A token expires after `JWT_EXPIRES_IN` (one hour by default). Verification pins the algorithm (`algorithms: ["HS256"]`).

## Testing evidence

Every request below was sent with `curl --include` (status line, headers and body) against the seeded database, in this order. Ids and dates change on every run, and the tokens are shortened on purpose. The seed data and the two users `ev-a-...` and `ev-b-...` (registered by these requests) are the only users involved.
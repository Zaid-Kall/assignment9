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
### 1. Registration: 201 and no hash in the response

```
curl --include -X POST http://localhost:3000/api/auth/register -H "Content-Type: application/json" --data '{"password":"Evidence-Pass-123","email":"ev-a-35301@example.com"}'

HTTP/1.1 201 Created
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 158
ETag: W/"9e-H1JG6HFy8ebtpJ2d7pkMSOdJF7k"
Date: Mon, 07 Dec 2026 08:18:39 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"email":"ev-a-35301@example.com","role":"user","createdAt":"2026-12-07T08:18:39.367Z","updatedAt":"2026-12-07T08:18:39.367Z","id":"6b166bdf362815ff36d851db"}
```

### 2. Registration with an extra role field still creates a normal user

```
curl --include -X POST http://localhost:3000/api/auth/register -H "Content-Type: application/json" --data '{"email":"ev-b-35301@example.com","password":"Evidence-Pass-123","role":"admin"}'

HTTP/1.1 201 Created
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 158
ETag: W/"9e-+ynBB9czZp/VYND0sWbz4UTSHwU"
Date: Mon, 07 Dec 2026 08:18:40 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"email":"ev-b-35301@example.com","role":"user","createdAt":"2026-12-07T08:18:40.102Z","updatedAt":"2026-12-07T08:18:40.102Z","id":"6b166be0362815ff36d851dc"}
```

### 3. Duplicate email: 409

```
curl --include -X POST http://localhost:3000/api/auth/register -H "Content-Type: application/json" --data '{"password":"Evidence-Pass-123","email":"ev-a-35301@example.com"}'

HTTP/1.1 409 Conflict
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 55
ETag: W/"37-uvtSUE4YzkNk4uHdI8qU42HDwLI"
Date: Mon, 07 Dec 2026 08:18:40 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"A record with the same email already exists"}
```

### 4. Invalid email: 400

```
curl --include -X POST http://localhost:3000/api/auth/register -H "Content-Type: application/json" --data '{"password":"Evidence-Pass-123","email":"not-an-email"}'

HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 62
ETag: W/"3e-2OTIjoYQB6wRJuxUEa6so7xokFw"
Date: Mon, 07 Dec 2026 08:18:41 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Validation failed","details":["email is not valid"]}
```

### 5. Too short password: 400

```
curl --include -X POST http://localhost:3000/api/auth/register -H "Content-Type: application/json" --data '{"password":"short","email":"short-35301@example.com"}'

HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 84
ETag: W/"54-Xrt1Y3Qcg2EguMMiaHRPjPi1ygw"
Date: Mon, 07 Dec 2026 08:18:41 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Validation failed","details":["password must have at least 8 characters"]}
```

### 6. Login: 200, a token and the user

The token is shortened here on purpose.

```
curl --include -X POST http://localhost:3000/api/auth/login -H "Content-Type: application/json" --data '{"password":"Evidence-Pass-123","email":"ev-a-35301@example.com"}'

HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 369
ETag: W/"171-8Wp1jqyIMLydha1Cg5q6kP4wuc8"
Date: Mon, 07 Dec 2026 08:18:42 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"token":"eyJhbGciOiJIUzI1NiIs...","user":{"email":"ev-a-35301@example.com","role":"user","createdAt":"2026-12-07T08:18:39.367Z","updatedAt":"2026-12-07T08:18:39.367Z","id":"6b166bdf362815ff36d851db"}}
```

### 7. Wrong password: 401

```
curl --include -X POST http://localhost:3000/api/auth/login -H "Content-Type: application/json" --data '{"password":"Wrong-Pass-999","email":"ev-a-35301@example.com"}'

HTTP/1.1 401 Unauthorized
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
WWW-Authenticate: Bearer
Content-Type: application/json; charset=utf-8
Content-Length: 37
ETag: W/"25-3YG4LRpklFolV4uVOnUIRm2hZA0"
Date: Mon, 07 Dec 2026 08:18:42 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Invalid email or password"}
```

### 8. Unknown email: 401 (looks the same as 7)

```
curl --include -X POST http://localhost:3000/api/auth/login -H "Content-Type: application/json" --data '{"password":"Wrong-Pass-999","email":"nobody-35301@example.com"}'

HTTP/1.1 401 Unauthorized
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
WWW-Authenticate: Bearer
Content-Type: application/json; charset=utf-8
Content-Length: 37
ETag: W/"25-3YG4LRpklFolV4uVOnUIRm2hZA0"
Date: Mon, 07 Dec 2026 08:18:43 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Invalid email or password"}
```

### 9. GET /api/me with a valid token: 200

```
curl --include -X GET http://localhost:3000/api/me -H "Authorization: Bearer TOKEN of user A"

HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 158
ETag: W/"9e-H1JG6HFy8ebtpJ2d7pkMSOdJF7k"
Date: Mon, 07 Dec 2026 08:18:43 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"email":"ev-a-35301@example.com","role":"user","createdAt":"2026-12-07T08:18:39.367Z","updatedAt":"2026-12-07T08:18:39.367Z","id":"6b166bdf362815ff36d851db"}
```

### 10. GET /api/me without a token: 401

```
curl --include -X GET http://localhost:3000/api/me

HTTP/1.1 401 Unauthorized
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
WWW-Authenticate: Bearer
Content-Type: application/json; charset=utf-8
Content-Length: 35
ETag: W/"23-5acMW0iwqotvKDNixkkFKwa08HY"
Date: Mon, 07 Dec 2026 08:18:43 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Authentication required"}
```

### 11. Tampered token: 401

Produced by decoding the payload of a valid token, changing role to admin, and putting it back with the old signature.

```
curl --include -X GET http://localhost:3000/api/me -H "Authorization: Bearer TAMPERED token"

HTTP/1.1 401 Unauthorized
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
WWW-Authenticate: Bearer
Content-Type: application/json; charset=utf-8
Content-Length: 35
ETag: W/"23-5acMW0iwqotvKDNixkkFKwa08HY"
Date: Mon, 07 Dec 2026 08:18:43 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Authentication required"}
```

### 12. Expired token: 401

Produced with jsonwebtoken and the real secret, using expiresIn of -10 seconds (already expired when signed).

```
curl --include -X GET http://localhost:3000/api/me -H "Authorization: Bearer EXPIRED token"

HTTP/1.1 401 Unauthorized
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
WWW-Authenticate: Bearer
Content-Type: application/json; charset=utf-8
Content-Length: 35
ETag: W/"23-5acMW0iwqotvKDNixkkFKwa08HY"
Date: Mon, 07 Dec 2026 08:18:44 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Authentication required"}
```

### 13. User A creates a book: 201

```
curl --include -X POST http://localhost:3000/api/books -H "Authorization: Bearer TOKEN of user A" -H "Content-Type: application/json" --data '{"title":"Evidence Book 35301","genre":"fiction","read":false,"author":"6b14633bd305aef5a4e1c702","year":2000}'

HTTP/1.1 201 Created
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Location: /api/books/6b166be5362815ff36d851df
Content-Type: application/json; charset=utf-8
Content-Length: 306
ETag: W/"132-DjRCvBFART2Qhk0vP7qqtA2dFBU"
Date: Mon, 07 Dec 2026 08:18:45 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"title":"Evidence Book 35301","author":{"name":"Carl Sagan","id":"6b14633bd305aef5a4e1c702"},"owner":"6b166bdf362815ff36d851db","year":2000,"genre":"fiction","read":false,"rating":null,"tags":[],"createdAt":"2026-12-07T08:18:45.421Z","updatedAt":"2026-12-07T08:18:45.421Z","id":"6b166be5362815ff36d851df"}
```

### 14. User B asks for the book of user A: 404

```
curl --include -X GET http://localhost:3000/api/books/6b166be5362815ff36d851df -H "Authorization: Bearer TOKEN of user B"

HTTP/1.1 404 Not Found
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 26
ETag: W/"1a-9K7Ys+5Z9m3qczPTmMk82VGBL7g"
Date: Mon, 07 Dec 2026 08:18:45 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Book not found"}
```

### 15. The id of user B (to compare with the owner below)

```
curl --include -X GET http://localhost:3000/api/me -H "Authorization: Bearer TOKEN of user B"

HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 158
ETag: W/"9e-+ynBB9czZp/VYND0sWbz4UTSHwU"
Date: Mon, 07 Dec 2026 08:18:45 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"email":"ev-b-35301@example.com","role":"user","createdAt":"2026-12-07T08:18:40.102Z","updatedAt":"2026-12-07T08:18:40.102Z","id":"6b166be0362815ff36d851dc"}
```

### 16. A book created with an owner in the body: the owner is still the authenticated user B

The body names user A as the owner, but the server sets the owner from the token.

```
curl --include -X POST http://localhost:3000/api/books -H "Authorization: Bearer TOKEN of user B" -H "Content-Type: application/json" --data '{"author":"6b14633bd305aef5a4e1c702","owner":"6b166bdf362815ff36d851db","year":2001,"genre":"fiction","read":false,"title":"Owner Test 35301"}'

HTTP/1.1 201 Created
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Location: /api/books/6b166be5362815ff36d851e0
Content-Type: application/json; charset=utf-8
Content-Length: 303
ETag: W/"12f-cw5pAde+NCfyNmvjcNEYFo7ROnA"
Date: Mon, 07 Dec 2026 08:18:45 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"title":"Owner Test 35301","author":{"name":"Carl Sagan","id":"6b14633bd305aef5a4e1c702"},"owner":"6b166be0362815ff36d851dc","year":2001,"genre":"fiction","read":false,"rating":null,"tags":[],"createdAt":"2026-12-07T08:18:45.703Z","updatedAt":"2026-12-07T08:18:45.703Z","id":"6b166be5362815ff36d851e0"}
```

### 17. A normal user deleting an author: 403

```
curl --include -X DELETE http://localhost:3000/api/authors/6b14633bd305aef5a4e1c702 -H "Authorization: Bearer TOKEN of user A"

HTTP/1.1 403 Forbidden
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 49
ETag: W/"31-tOIbbMEhPTFcjU/BM6gto+l5irk"
Date: Mon, 07 Dec 2026 08:18:45 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"You do not have permission to do this"}
```

### 18. The administrator deletes an author without books: 204

```
curl --include -X DELETE http://localhost:3000/api/authors/6b166be5362815ff36d851e1 -H "Authorization: Bearer TOKEN of the administrator"

HTTP/1.1 204 No Content
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Date: Mon, 07 Dec 2026 08:18:46 GMT
Connection: keep-alive
Keep-Alive: timeout=5

```

### 19. The administrator deletes an author who still has books: 409

The 409 comes from the rule that an author with books (of any user) cannot be deleted, even by an administrator.

```
curl --include -X DELETE http://localhost:3000/api/authors/6b14633bd305aef5a4e1c702 -H "Authorization: Bearer TOKEN of the administrator"

HTTP/1.1 409 Conflict
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 69
ETag: W/"45-bY2v0aMjADfqSrq0maCKxFlTVPk"
Date: Mon, 07 Dec 2026 08:18:46 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Cannot delete this author: 3 book(s) still belong to them"}
```

### 20. Statistics of alice@example.com

```
curl --include -X GET http://localhost:3000/api/stats -H "Authorization: Bearer TOKEN of alice"

HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 112
ETag: W/"70-WQ0I9akgaq1P7E6SbkAMB+2uqko"
Date: Mon, 07 Dec 2026 08:18:48 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"total":5,"read":3,"unread":2,"averageRating":4.67,"byGenre":{"fantasy":1,"fiction":1,"history":1,"science":2}}
```

### 21. Statistics of bob@example.com (different numbers)

```
curl --include -X GET http://localhost:3000/api/stats -H "Authorization: Bearer TOKEN of bob"

HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 99
ETag: W/"63-CwKkFvcb4pBc/7CSeDPFtcA21/0"
Date: Mon, 07 Dec 2026 08:18:48 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"total":5,"read":2,"unread":3,"averageRating":4.5,"byGenre":{"fantasy":1,"fiction":3,"history":1}}
```

### 22. Preflight OPTIONS request for a call that carries the Authorization header

Sent without a token, like a browser does. The server answers it before requireAuth.

```
curl --include -X OPTIONS http://localhost:3000/api/books -H "Origin: http://localhost:5173" -H "Access-Control-Request-Method: GET" -H "Access-Control-Request-Headers: authorization"

HTTP/1.1 204 No Content
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin, Access-Control-Request-Headers
Access-Control-Allow-Methods: GET,HEAD,PUT,PATCH,POST,DELETE
Access-Control-Allow-Headers: authorization
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Length: 0
Date: Mon, 07 Dec 2026 08:18:48 GMT
Connection: keep-alive
Keep-Alive: timeout=5

```
# Experiments

## Hashing time on this computer

```
SHA-256 (one hash): average 0.02 ms over 1000 runs
bcrypt cost 10: average 148.99 ms over 5 runs
bcrypt cost 12: average 575.77 ms over 5 runs
bcrypt cost 14: average 2257.10 ms over 3 runs
```

## Login timing

```
Existing email, wrong password: average 576.2 ms, min 568.2 ms, max 611.6 ms (10 requests)
Unknown email: average 685.5 ms, min 568.9 ms, max 1,059.1 ms (10 requests)
```

## Tampered token: jwt.decode against jwt.verify

```
Original payload: {"sub":"6b14633bd305aef5a4e1c6fb","role":"user","iat":1796632967,"exp":1796636567}
jwt.decode (does not check the signature): {"sub":"6b14633bd305aef5a4e1c6fb","role":"admin","iat":1796632967,"exp":1796636567}
jwt.verify: JsonWebTokenError: invalid signature
```

## mongosh: db.users.findOne()

```
{
  _id: ObjectId('6b166bdf362815ff36d851db'),
  email: 'ev-a-35301@example.com',
  passwordHash: '$2b$12$DxZVJrs743sXR2h7gYlHSuM2sOOc9gKfyIYYGTzIYgRNyxmMWW.v6',
  role: 'user',
  createdAt: ISODate('2026-12-07T08:18:39.367Z'),
  updatedAt: ISODate('2026-12-07T08:18:39.367Z'),
  __v: 0
}
```

## mongosh: db.books.findOne()

```
{
  _id: ObjectId('6b166be5362815ff36d851df'),
  title: 'Evidence Book 35301',
  author: ObjectId('6b14633bd305aef5a4e1c702'),
  owner: ObjectId('6b166bdf362815ff36d851db'),
  year: 2000,
  genre: 'fiction',
  read: false,
  rating: null,
  tags: [],
  createdAt: ISODate('2026-12-07T08:18:45.421Z'),
  updatedAt: ISODate('2026-12-07T08:18:45.421Z'),
  __v: 0
}
```

## Preflight (CORS) evidence

The browser sends an `OPTIONS` request first, because the client sends an `Authorization` header and a JSON body from another origin (`localhost:5173` to `localhost:3000`). The curl evidence above shows the answer: status `204`, `Access-Control-Allow-Headers: authorization` and `Access-Control-Allow-Methods: GET,HEAD,PUT,PATCH,POST,DELETE`. The server log shows the same order for every page load, for example `OPTIONS /api/me 204` followed by `GET /api/me 200`. The preflight carries no token, so `cors` must answer it before `requireAuth` sees it.

## Answers to the reasoning questions

### Question 1: why `cors` comes before `requireAuth`

I moved `app.use(cors(...))` below the `requireAuth` lines (after the login route) and restarted the server. Login in the browser then failed. The console showed: `Access to fetch at 'http://localhost:3000/api/auth/login' from origin 'http://localhost:5173' has been blocked by CORS policy: No 'Access-Control-Allow-Origin' header is present on the requested resource.` The network line said `POST http://localhost:3000/api/auth/login net::ERR_FAILED 200 (OK)`. So the server really answered `200`, but the browser threw the answer away because it had no CORS header, and the page only showed "Cannot reach the server. Is it running?". The protected routes would fail even earlier: the preflight request has no token, so `requireAuth` would answer it with `401` before `cors` could add its headers. `cors` has to be first so every answer, including errors and preflights, carries the CORS headers. I moved the line back afterwards (`git checkout server/server.js`) and login worked again.

### Question 2: bcrypt compared with SHA-256

On this computer one SHA-256 hash took about 0.02 ms (average of 1000 runs). bcrypt with cost 12 took about 575.77 ms (average of 5 runs), roughly 29,000 times slower. Each cost step doubles the work: cost 10 took 148.99 ms, cost 12 took 575.77 ms and cost 14 took 2257.10 ms (about 4 times more for every 2 steps). For someone who steals the database, SHA-256 allows about 50,000 guesses per second on one core in my measurement, while bcrypt cost 12 allows less than 2 guesses per second. For a real user the same delay is only about half a second per login, which is acceptable. Cost 14 (over 2 seconds) would make every login slow and make it easy to overload the server with login requests, so I chose 12.

### Question 3: decoding compared with verifying a token

I changed the payload of a token to `role: admin` and kept the old signature. `jwt.decode` happily showed `role: admin`, because the payload is only base64url text, not encrypted and not checked. `jwt.verify` threw `JsonWebTokenError: invalid signature`. The server always uses `jwt.verify` with `algorithms: ["HS256"]` and answers `401` (see the tampered token evidence above). A token can be read by anyone, but it cannot be changed without the secret, so the server must never trust a token it has only decoded.

### Question 4: 401, 403 and 404

- `401`: no token, a tampered token or an expired token, for example `GET /api/me` without a header. The server does not know who is calling.
- `403`: the caller is known but not allowed, for example a normal user sending `DELETE /api/authors/:id`. Only the admin may do that.
- `404`: a user asks for a book that belongs to another user. Every book query includes `owner: req.user._id`, so the server answers exactly as if the book did not exist. A `403` would tell the caller that the book exists.

### Question 5: login messages and timing

A wrong password and an unknown email both return `401` with the same body `Invalid email or password`, the same `WWW-Authenticate: Bearer` header and even the same ETag, so the answer does not show which emails exist. For timing, 10 requests with an existing email and a wrong password took 576.2 ms on average (min 568.2, max 611.6), and 10 requests with an unknown email took 685.5 ms on average (min 568.9, max 1059.1). The two minimum values are almost equal; the higher average comes from one slow request (1059.1 ms), so with this few samples I see no reliable timing difference. The login code compares the password with a dummy hash when the email is unknown, so both cases pay for one bcrypt comparison. What still leaks: registration answers `409` for an email that already exists, so someone can find out which emails have an account. A real service would send a neutral message and tell the owner by email.

### Question 6: what logout really does

I logged in as alice, saved the token in a variable in the browser console, clicked Log out, and then sent `GET /api/me` with the old token. The server answered `200`. Log out only removes the session from `localStorage` in the browser. The server keeps no list of tokens, so a token stays valid until it expires (1 hour here). To really end a session the server would need extra state: a denylist of token ids (`jti`) checked on each request, a token version number stored on the user, or very short access tokens together with refresh tokens that can be revoked.

### Question 7: where the token is stored

I store the session in `localStorage` because it is simple and the client sends the token in the `Authorization` header. The risk is XSS: any script that runs on the page can read `localStorage` and steal the token. An `httpOnly` cookie cannot be read by JavaScript, which removes that risk, but the browser then sends it automatically on every request to the server, so the app needs protection against CSRF (`SameSite` cookies and a CSRF token). Neither choice is perfect; they move the risk from XSS to CSRF.

## Self-study notes

- bcrypt only uses the first 72 bytes of a password, so the server rejects longer passwords instead of silently cutting them.
- Login compares against a dummy hash when the email is unknown, so the unknown-email path also runs bcrypt and takes about the same time.
- The `JWT_SECRET` was generated with `crypto.randomBytes(48)`; a short or guessable secret would let anyone forge tokens.
- `jwt.verify` is called with `algorithms: ["HS256"]`, so a token that claims another algorithm (for example `none`) is refused. It throws `TokenExpiredError` for an old token and `JsonWebTokenError` for a bad one.
- A `401` answer should include a `WWW-Authenticate: Bearer` header; the server adds it.
- To test an expired token I signed one with a negative `expiresIn`; the server answered `401`.
- Refresh tokens: a short-lived access token plus a long-lived refresh token that the server stores and can revoke. I only studied the idea and did not build it.

## Challenges

- The seed script failed with `E11000 duplicate key` because the database still had the old index on `author` and `title`. The new unique index is per owner, so I added `Book.syncIndexes()` to the seed script to remove the old one.
- After the first login the page asked for the books before the token was set. I fixed it by reading the saved session in the state initializer of `AuthContext`, so the token is set before the first request.
- `react-router` was not installed in the client and the import failed, so I installed it and imported from `"react-router"`.
- The browser autofilled an old password and login failed with `Invalid email or password`; typing the seed password fixed it.
- Moving `cors` for the experiment broke login in the browser, which is why the final order puts it right after `express.json` and before every auth route.

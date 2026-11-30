# Reading List with MongoDB

A reading list application: an Express 5 REST API that stores authors and books in MongoDB through Mongoose, and a React client that uses it.

## Requirements

- Node.js 20.6 or newer (the server scripts use `--env-file`)
- Docker Desktop (for the MongoDB container)

## Install and run

All commands start from the root folder of the project.

### 1. Start MongoDB

```
docker compose up -d
```

This starts the `mongo:8` container, published only on `127.0.0.1:27017`. The data is kept in the named volume `mongo-data`, so it survives `docker compose down` and container restarts.

### 2. Start the server

```
cd server
npm install
```

Create the local environment file from the example (PowerShell: `Copy-Item .env.example .env`, other shells: `cp .env.example .env`).

Fill the database with sample data (6 authors and 10 books). The script deletes the old documents first, so it can be run again at any time:

```
npm run seed
```

Start the server:

```
npm run dev
```

`npm run dev` restarts the server when a file changes. For a normal start use `npm start`. The server listens on `http://localhost:3000`.

### 3. Start the client

In another terminal:

```
cd client
npm install
```

Create the local environment file (`Copy-Item .env.example .env`), then:

```
npm run dev
```

Open `http://localhost:5173`.

## Environment variables

The `.env` files are not committed. Each folder has a `.env.example` that shows the expected values.

| Variable | Used by | Example | Meaning |
| --- | --- | --- | --- |
| `PORT` | server | `3000` | port of the API |
| `CLIENT_ORIGIN` | server | `http://localhost:5173` | the only origin allowed by CORS |
| `MONGODB_URI` | server | `mongodb://127.0.0.1:27017/readinglist` | connection string of the database |
| `VITE_API_URL` | client | `http://localhost:3000` | base URL of the API |

## File organization

```
compose.yaml            MongoDB container (mongo:8, port 127.0.0.1:27017, named volume)
server/
  server.js             Express app: routes, error handling, connect-then-listen
  seed.js               sample data script (npm run seed)
  models/
    Author.js           Author schema (unique name, born)
    Book.js             Book schema (author reference, rating rule, tags, unique index)
    toJSON.js           shared toJSON transform (_id to id, removes __v)
  .env.example
client/
  src/
    api/
      request.js        shared request helper, ApiError, query builder
      books.js          book and statistics calls
      authors.js        author calls
    components/
      BookForm.jsx      add and edit form (author select, tags, errors)
      BookList.jsx      list of books
      BookControls.jsx  search, author, genre, read, sort controls
      AuthorsPanel.jsx  add and delete authors
      StatsPanel.jsx    statistics from /api/stats
    App.jsx             state, data loading, pagination
  .env.example
```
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

## API evidence with curl

All commands were run against the real server with the database filled by `npm run seed`. The ids are the ones created by that seed run. To keep the page short, the headers `X-Powered-By`, `Access-Control-*`, `Vary`, `ETag`, `Date`, `Connection` and `Keep-Alive` are removed from the outputs below; everything else is the exact output. The flag `--silent` was also used, only to hide the progress meter. The JSON bodies were sent from a file (`body.json`), and its content is shown before each command.

### 1. List with several query parameters and X-Total-Count

```
curl --include -X GET "http://localhost:3000/api/books?genre=fiction&sort=year&order=desc&limit=3"
```

```
HTTP/1.1 200 OK
X-Total-Count: 4
Content-Type: application/json; charset=utf-8

[{"title":"Dune Messiah","author":{"name":"Frank Herbert","id":"6b0d752478657d56078c2af6"},"year":1969,"genre":"fiction","read":false,"rating":null,"tags":["sci-fi"],"createdAt":"2026-11-30T13:07:48.223Z","updatedAt":"2026-11-30T13:07:48.223Z","id":"6b0d752478657d56078c2afd"},{"title":"Dune","author":{"name":"Frank Herbert","id":"6b0d752478657d56078c2af6"},"year":1965,"genre":"fiction","read":true,"rating":5,"tags":["sci-fi","classic"],"createdAt":"2026-11-30T13:07:48.222Z","updatedAt":"2026-11-30T13:07:48.222Z","id":"6b0d752478657d56078c2afc"},{"title":"1984","author":{"name":"George Orwell","id":"6b0d752478657d56078c2afb"},"year":1949,"genre":"fiction","read":true,"rating":5,"tags":["classic","dystopia"],"createdAt":"2026-11-30T13:07:48.224Z","updatedAt":"2026-11-30T13:07:48.224Z","id":"6b0d752478657d56078c2b04"}]
```

There are 4 fiction books, `limit=3` returns 3 of them, newest year first, and `X-Total-Count: 4` tells the client the total so it can compute the number of pages.

### 2. One book with its author populated

```
curl --include -X GET http://localhost:3000/api/books/6b0d752478657d56078c2b04
```

```
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

{"title":"1984","author":{"name":"George Orwell","id":"6b0d752478657d56078c2afb"},"year":1949,"genre":"fiction","read":true,"rating":5,"tags":["classic","dystopia"],"createdAt":"2026-11-30T13:07:48.224Z","updatedAt":"2026-11-30T13:07:48.224Z","id":"6b0d752478657d56078c2b04"}
```

The book stores only the id of its author. `populate` replaces it with the author document (name and id), and the shared `toJSON` transform renames `_id` to `id` and removes `__v`.

### 3. One author

```
curl --include -X GET http://localhost:3000/api/authors/6b0d752478657d56078c2afb
```

```
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

{"name":"George Orwell","born":1903,"createdAt":"2026-11-30T13:07:48.199Z","updatedAt":"2026-11-30T13:07:48.199Z","id":"6b0d752478657d56078c2afb"}
```

### 4. Statistics before a change

```
curl --include -X GET http://localhost:3000/api/stats
```

```
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

{"total":10,"read":5,"unread":5,"averageRating":4.6,"byGenre":{"fantasy":2,"fiction":4,"history":2,"science":2}}
```

### 5. Create a book: 201 Created and Location

`body.json`:

```
{"title":"Homage to Catalonia","author":"6b0d752478657d56078c2afb","year":1938,"genre":"history","tags":["memoir"]}
```

```
curl --include -X POST http://localhost:3000/api/books -H "Content-Type: application/json" --data-binary @body.json
```

```
HTTP/1.1 201 Created
Location: /api/books/6b0d7542266ac67920f333bb
Content-Type: application/json; charset=utf-8

{"title":"Homage to Catalonia","author":{"name":"George Orwell","id":"6b0d752478657d56078c2afb"},"year":1938,"genre":"history","read":false,"rating":null,"tags":["memoir"],"createdAt":"2026-11-30T13:08:18.866Z","updatedAt":"2026-11-30T13:08:18.866Z","id":"6b0d7542266ac67920f333bb"}
```

The status is 201 and the `Location` header holds the address of the new book.

### 6. Statistics after the change

```
curl --include -X GET http://localhost:3000/api/stats
```

```
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

{"total":11,"read":5,"unread":6,"averageRating":4.6,"byGenre":{"fantasy":2,"fiction":4,"history":3,"science":2}}
```

Compared with item 4: `total` went from 10 to 11, `unread` from 5 to 6 and `history` from 2 to 3, because of the book created in item 5.

### 7. 400 invalid body with `details`

`body.json`:

```
{"title":"","author":"6b0d752478657d56078c2afb","year":3000,"genre":"poetry"}
```

```
curl --include -X POST http://localhost:3000/api/books -H "Content-Type: application/json" --data-binary @body.json
```

```
HTTP/1.1 400 Bad Request
Content-Type: application/json; charset=utf-8

{"error":"Validation failed","details":["title is required","year must be an integer between 1000 and the current year","genre must be one of: fiction, non-fiction, science, history, fantasy, other"]}
```

Mongoose validation reports every broken field, and the error helper turns them into the `details` list.

### 8. 400 rating for an unread book

`body.json`:

```
{"title":"Rating Test","author":"6b0d752478657d56078c2afb","year":2000,"read":false,"rating":5}
```

```
curl --include -X POST http://localhost:3000/api/books -H "Content-Type: application/json" --data-binary @body.json
```

```
HTTP/1.1 400 Bad Request
Content-Type: application/json; charset=utf-8

{"error":"Validation failed","details":["rating is allowed only when read is true"]}
```

### 9. 400 malformed id

```
curl --include -X GET http://localhost:3000/api/books/abc
```

```
HTTP/1.1 400 Bad Request
Content-Type: application/json; charset=utf-8

{"error":"Invalid id"}
```

### 10. 404 well-formed id that does not exist

```
curl --include -X GET http://localhost:3000/api/books/000000000000000000000000
```

```
HTTP/1.1 404 Not Found
Content-Type: application/json; charset=utf-8

{"error":"Book not found"}
```

An id that is not a valid ObjectId is a client mistake (400, item 9). A valid id that matches nothing is a missing resource (404).

### 11. 400 author id that does not exist

`body.json`:

```
{"title":"Rating Test","author":"000000000000000000000000","year":2000}
```

```
curl --include -X POST http://localhost:3000/api/books -H "Content-Type: application/json" --data-binary @body.json
```

```
HTTP/1.1 400 Bad Request
Content-Type: application/json; charset=utf-8

{"error":"author must be the id of an existing author"}
```

### 12. 409 duplicate book (same title, other letter case)

`body.json`:

```
{"title":"HOMAGE TO CATALONIA","author":"6b0d752478657d56078c2afb","year":1938}
```

```
curl --include -X POST http://localhost:3000/api/books -H "Content-Type: application/json" --data-binary @body.json
```

```
HTTP/1.1 409 Conflict
Content-Type: application/json; charset=utf-8

{"error":"A record with the same author and title already exists"}
```

The check is done by the unique index on author and title with a case-insensitive collation, not by a query in the route. The title here is written in capital letters, and it is still refused.

### 13. 409 delete an author who still has books

```
curl --include -X DELETE http://localhost:3000/api/authors/6b0d752478657d56078c2afb
```

```
HTTP/1.1 409 Conflict
Content-Type: application/json; charset=utf-8

{"error":"Cannot delete this author: 3 book(s) still belong to them"}
```

The count is 3 because the book from item 5 still existed at that moment.

### 14. 204 delete a book

```
curl --include -X DELETE http://localhost:3000/api/books/6b0d7542266ac67920f333bb
```

```
HTTP/1.1 204 No Content
```

There is no body.

### 15. 404 when the same delete is repeated

```
curl --include -X DELETE http://localhost:3000/api/books/6b0d7542266ac67920f333bb
```

```
HTTP/1.1 404 Not Found
Content-Type: application/json; charset=utf-8

{"error":"Book not found"}
```

### 16. 400 malformed JSON body

`body.json`:

```
{"title":
```

```
curl --include -X POST http://localhost:3000/api/books -H "Content-Type: application/json" --data-binary @body.json
```

```
HTTP/1.1 400 Bad Request
Content-Type: application/json; charset=utf-8

{"error":"Request body is not valid JSON"}
```

### 17. 404 unknown route

```
curl --include -X GET http://localhost:3000/api/nothing
```

```
HTTP/1.1 404 Not Found
Content-Type: application/json; charset=utf-8

{"error":"Not found"}
```

## MongoDB shell output

These outputs come from `mongosh` running inside the MongoDB container, after `npm run seed`. Each command was run like this (the first one is shown; the others only change the expression):

```
docker compose exec -T mongo mongosh readinglist --quiet --eval "db.books.findOne()"
```

### `db.books.findOne()`

```
{
  _id: ObjectId('6b0d752478657d56078c2afc'),
  title: 'Dune',
  author: ObjectId('6b0d752478657d56078c2af6'),
  year: 1965,
  genre: 'fiction',
  read: true,
  rating: 5,
  tags: [ 'sci-fi', 'classic' ],
  __v: 0,
  createdAt: ISODate('2026-11-30T13:07:48.222Z'),
  updatedAt: ISODate('2026-11-30T13:07:48.222Z')
}
```

- `_id` is an `ObjectId`, created automatically for every document.
- `author` is only the `ObjectId` of the author document (a reference). The name of the author is not copied into the book. The API fills it in with `populate`, as shown in the curl evidence.
- `tags` is an embedded array inside the book. Tags have no collection of their own, because they belong to one book and are never queried alone.
- `createdAt` and `updatedAt` are added by the `timestamps` option and are stored as real dates (`ISODate`), not as text.
- `__v` is the version key that Mongoose adds. It is stored in the database, but the shared `toJSON` transform removes it from the API output, together with the change of `_id` to `id`.

### `db.authors.findOne()`

```
{
  _id: ObjectId('6b0d752478657d56078c2af6'),
  name: 'Frank Herbert',
  born: 1920,
  __v: 0,
  createdAt: ISODate('2026-11-30T13:07:48.197Z'),
  updatedAt: ISODate('2026-11-30T13:07:48.197Z')
}
```

This `_id` is the same value that appears in the `author` field of the book above. That value is the link between the two collections.

### `db.books.getIndexes()`

```
[
  { v: 2, key: { _id: 1 }, name: '_id_' },
  {
    v: 2,
    key: { author: 1, title: 1 },
    name: 'author_1_title_1',
    unique: true,
    collation: {
      locale: 'en',
      caseLevel: false,
      caseFirst: 'off',
      strength: 2,
      numericOrdering: false,
      alternate: 'non-ignorable',
      maxVariable: 'punct',
      normalization: false,
      backwards: false,
      version: '57.1'
    }
  }
]
```

- `_id_` is the index that MongoDB always creates for `_id`.
- `author_1_title_1` is the compound unique index on `author` and `title`. It is what refuses a second book with the same title for the same author, and the error code 11000 of this index becomes the 409 response (curl evidence 12).
- `collation` with `locale: 'en'` and `strength: 2` makes the comparison case-insensitive, so `Homage to Catalonia` and `HOMAGE TO CATALONIA` count as the same title. The other collation fields are defaults filled in by MongoDB.

### `db.authors.getIndexes()`

```
[
  { v: 2, key: { _id: 1 }, name: '_id_' },
  { v: 2, key: { name: 1 }, name: 'name_1', unique: true }
]
```

`name_1` is the unique index on the author name. It has no collation, so this uniqueness is case-sensitive: `Frank Herbert` and `frank herbert` would be accepted as two different authors. The task asks only for a unique name, so I kept it simple, but this is a known limit.

## Answers to the reasoning questions

### 1. Persistence

*Experiment.* I ran the three steps and, after each one, asked the server for `GET /api/stats` to see how many books were left.

| Step | Result of `GET /api/stats` |
| --- | --- |
| Restart of the server (the container was not touched) | `{"total":10,"read":5,"unread":5,"averageRating":4.6,"byGenre":{"fantasy":2,"fiction":4,"history":2,"science":2}}` |
| `docker compose down`, then `docker compose up -d` | the same 10 books: `{"total":10,"read":5,"unread":5,"averageRating":4.6,"byGenre":{"fantasy":2,"fiction":4,"history":2,"science":2}}` |
| `docker compose down -v`, then `docker compose up -d` (no seed) | `{"total":0,"read":0,"unread":0,"averageRating":null,"byGenre":{}}` |

After the first two steps the data was still there. After `down -v` the database was empty.

The books live in MongoDB, not in the memory of the Node process, so restarting the server cannot remove them. `docker compose down` removes the container and its network but not the named volume, and in `compose.yaml` the line `mongo-data:/data/db` mounts that volume on the folder where MongoDB writes its files, so the new container found the old data. The option `-v` also deletes the named volume `mongo-data` (the one declared at the bottom of `compose.yaml`), and that is why the data was lost. The unique indexes were stored in the same volume, so they were lost too: I restarted the server, so `Model.init()` built them again, and then I ran `npm run seed`.
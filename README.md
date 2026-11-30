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

### 2. `unique`

*Experiment.* In a scratch script I called `Book.create` twice with the same title and the same author. The first insert worked. The second one failed with the error name `MongoServerError` and the code `11000`; the message says `E11000 duplicate key error collection: readinglist.books index: author_1_title_1 ...`. It is not a Mongoose `ValidationError`: I checked it with `instanceof` and the answer was `false`.

`unique` is not a validator because it does not check anything in JavaScript. It only asks MongoDB to build a unique index, and the database refuses the second write when it happens, so Mongoose cannot know the result before the insert. My helper function that translates database errors looks at `err.code === 11000` and answers `409` with `{ "error": "A record with the same author and title already exists" }`. A search before the insert would not be safe, because two requests arriving at the same time could both pass it.

### 3. Update validators

*Experiment.* In a scratch script I changed the `year` of the book `Dune` to a year in the future (the current year plus 5) in three ways:

| Way | What happened |
| --- | --- |
| `findByIdAndUpdate` with no options | The update was accepted, and the database contained `year: 2031` |
| `findByIdAndUpdate` with `runValidators: true` | `ValidationError: year must be an integer between 1000 and the current year`; the year in the database stayed 1965 |
| find, change, then `save()` | `ValidationError` with the same message; the year stayed 1965 |

Without options, Mongoose does not run the schema validators on an update, so wrong data went into the database. I put the year back to 1965 after the test.

I also tried an extra update: `rating: 4` on `Dune`, which is a read book, with `runValidators: true`. It was rejected with `rating is allowed only when read is true`, although the book is read. The rule needs the value of `read`, but in an update validator the function does not receive the whole document, so it cannot see it. With find, change and `save()`, Mongoose validates the whole document with all its fields, so the `rating` rule works even when only `read` or only `rating` is sent, and nobody can forget an option. This is why `PATCH` and `PUT` use find, change and `save()`.

### 4. Not found and invalid

A **malformed** id is a string that can never be an ObjectId, for example `abc`. A **well-formed** id has the right shape (24 hex characters) but no document has it, for example `000000000000000000000000`. My routes check the id with `mongoose.isObjectIdOrHexString`, and the helper that translates database errors also turns a `CastError` (what Mongoose throws when it cannot cast a value to an ObjectId) into a `400`, so a malformed id always gets `400` with `{ "error": "Invalid id" }`. With a well-formed id the query runs normally and finds nothing (`null`), so Mongoose gives no error, and the route answers `404` with `{ "error": "Book not found" }`. The first case is a mistake of the client, the second one is a valid request for something that does not exist (curl evidence 9 and 10).

### 5. Embedding and referencing

The tags are embedded because they belong to one book, they are small (at most 5 short strings), they are always read together with the book, and nobody needs a tag as a separate thing. The author is referenced because one author has many books, the author has its own resource (create, change, delete) and its own rules, and if the name were copied into every book, a change or a mistake in one copy would make the books disagree. If tags needed their own data (for example a description or a colour) or a page that lists all the books of a tag and lets the user rename a tag everywhere, I would make them a collection of their own and reference them. If an author were only a free text name that is typed in one book and is never shared, I would embed it.

### 6. Integrity and `populate`

*Experiment.* I did not edit the code of the route. I deleted the author straight in the database with `mongosh`, which skips the check of the route, so the effect is the same as removing the check. I deleted `Carl Sagan`, who has one book, `Cosmos`, and then asked for that book.

Before the deletion (the author is populated):

```
curl --include http://localhost:3000/api/books/6b0d7bb710c93281dff4acc6

HTTP/1.1 200 OK

{"title":"Cosmos","author":{"name":"Carl Sagan","id":"6b0d7bb710c93281dff4acbd"},"year":1980,"genre":"science","read":false,"rating":null,"tags":[],"createdAt":"2026-11-30T13:35:51.355Z","updatedAt":"2026-11-30T13:35:51.355Z","id":"6b0d7bb710c93281dff4acc6"}
```

The deletion:

```
db.authors.deleteOne({ name: 'Carl Sagan' })
{ acknowledged: true, deletedCount: 1 }
```

After the deletion:

```
curl --include http://localhost:3000/api/books/6b0d7bb710c93281dff4acc6

HTTP/1.1 200 OK

{"title":"Cosmos","author":null,"year":1980,"genre":"science","read":false,"rating":null,"tags":[],"createdAt":"2026-11-30T13:35:51.355Z","updatedAt":"2026-11-30T13:35:51.355Z","id":"6b0d7bb710c93281dff4acc6"}
```

The book is still there, with status `200`, but its `author` is `null`: the book keeps the id of an author that no longer exists, and `populate` finds nothing to put in its place. The list of books shows the same `null`, and the client prints "Unknown author". MongoDB has no foreign keys, so nothing stops this on its own. This is why the route that deletes an author counts the books of that author first and answers `409` when there are some. After the experiment I ran `npm run seed` to restore the data.

*What `populate` does for ten books.* I turned on the Mongoose debug log (self-study notes below) and asked for 10 books with `populate("author", "name")`. Mongoose sent **2 queries**, not 11:

```
query 1: books.find [{},{"limit":10}]
query 2: authors.find [{"_id":{"$in":["6b0d7bb710c93281dff4acb9","6b0d7bb710c93281dff4acba","6b0d7bb710c93281dff4acbb","6b0d7bb710c93281dff4acbc","6b0d7bb710c93281dff4acbd","6b0d7bb710c93281dff4acbe"]}},{"projection":{"name":1}}]
```

First it reads the books. Then it collects the author ids of those books (the six different ids), reads all those authors in one query with `$in`, and puts each author into the right book in memory.

### 7. Secrets and configuration

The connection string is written in `server/.env` (my real local file). It is also shown, with the local example value `mongodb://127.0.0.1:27017/readinglist`, in `server/.env.example` and in this README. The files that are committed are `.env.example` and the code, which only reads `process.env.MONGODB_URI` and has no password inside it. `server/.env` is listed in `.gitignore` and is **not** committed. A classmate (or a hosted database such as Atlas) copies `.env.example` to `.env` and changes the value of `MONGODB_URI` there, or sets the same variable in the settings of the hosting service. No code is edited, because the scripts load the file with `--env-file=.env`.

## Self-study notes

### Case-insensitive unique title

The unique index of the books is a compound index on `author` and `title` that is created with a **collation**: `{ locale: "en", strength: 2 }`. Strength 2 ignores the difference between capital and small letters, so the database itself treats `Homage to Catalonia` and `HOMAGE TO CATALONIA` as the same title for the same author. The other way I found was an extra field with the title in lower case, but then the code must keep that field in sync, and the database would not protect me if some code forgot to. I tested it: in the curl evidence (item 12) the title written in capital letters is refused with `409`, and `db.books.getIndexes()` shows the collation on the index.

### Statistics with the aggregation pipeline

`GET /api/stats` is computed by the database with `aggregate` and `$group`, not by loading every book into JavaScript. One pipeline groups all the books into one result: `$sum` counts them, `$cond` is used to count only the books with `read: true`, and `$avg` calculates the average rating. A second pipeline groups the books by `genre` and counts each group, so a genre with no books does not appear. `$avg` ignores `null` ratings and gives `null` when no book is rated, and the route sends that as `averageRating: null`. I chose this because the work is done where the data is, the server does not keep all the books in memory, and the numbers are always computed from the current data.

### `isValidObjectId` and `isObjectIdOrHexString`

The Mongoose documentation says that `isValidObjectId` returns `true` for any value that Mongoose can cast to an ObjectId (its examples are the 12 character string `'0123456789ab'` and the number `6`), while `isObjectIdOrHexString` returns `true` only for a real `ObjectId` or a 24 character hex string. I tried both with a scratch script:

| Value | `isValidObjectId` | `isObjectIdOrHexString` |
| --- | --- | --- |
| a real 24 character id | true | true |
| `"62261a65d66c6be0a63c051f"` | true | true |
| `"abc"` | false | false |
| `"abcdefghijkl"` (12 characters) | false | false |
| `"0123456789ab"` (example of the documentation) | false | false |
| the number `6` (example of the documentation) | false | false |
| the number `123456789012` | false | false |
| `null` | false | false |

In the version that is installed here, both functions gave the same answer for every value I tried, including the two examples of the documentation, so I could not reproduce the difference. I use `isObjectIdOrHexString` for ids because its meaning is strict (only real ids) and does not depend on the version.

### Mongoose debug log and `populate`

`mongoose.set("debug", true)` makes Mongoose print every query it sends to MongoDB. I used a function instead of `true` to print them in a short form:

```
mongoose.set("debug", (collectionName, method, ...args) => {
  console.log(collectionName + "." + method, JSON.stringify(args));
});
```

With this log, a request for 10 books with `populate("author", "name")` showed **2 queries**: `books.find` with `limit: 10`, and one `authors.find` with `_id: { $in: [ ...the 6 author ids... ] }`. The full lines are in the answer to question 6.

### `lean()` and the `toJSON` transform

`lean()` returns plain JavaScript objects instead of Mongoose documents. This is faster, but the `toJSON` transform belongs to the document, so a lean object does not go through it. I compared the two with a scratch script:

```
keys with lean():            _id, title, author, year, genre, read, rating, tags, __v, createdAt, updatedAt
keys of document.toJSON():   title, author, year, genre, read, rating, tags, createdAt, updatedAt, id
```

With `lean()` the client would receive `_id` and `__v` and no `id`. The responses in the curl evidence have `id` and no `_id`, which shows that the routes send documents that pass through the transform.

### Reading the MongoDB logs

`docker compose logs --tail 25 mongo` prints the last 25 lines that the `mongo` service wrote (`--tail` limits the number of lines, and adding `-f` follows the log live). MongoDB writes one JSON object per line with the time in UTC (`t`), the severity (`s`, `I` means information), the component (`c`), a message (`msg`) and details (`attr`). In my log I saw two kinds of lines:

- `NETWORK` lines with `"msg":"Connection ended"` and a `connectionCount` that goes down (6, 5, 4): the connections of a script that used the database were closing when it finished.
- `WTCHKPT` lines from the storage engine (WiredTiger) about a **checkpoint**, which is how it writes the data to disk. They appear about once a minute.

There were no error lines.

## Sorting by rating: where the unrated books appear

A book that is not rated has `rating: null`. MongoDB sorts `null` before every number, so the position of the unrated books depends on the direction of the sort. I tested it with the 10 books of the seed data (5 are rated and 5 are not):

| Request | Result |
| --- | --- |
| `GET /api/books?sort=rating&order=asc&limit=4` | `Dune Messiah`, `The Lord of the Rings`, `Homo Deus`, `Cosmos`: all four have `rating: null` |
| `GET /api/books?sort=rating&order=desc&limit=10` | `Dune` 5, `A Brief History of Time` 5, `1984` 5, `The Hobbit` 4, `Sapiens` 4, then `Dune Messiah`, `The Lord of the Rings`, `Homo Deus`, `Cosmos`, `Animal Farm` with `null` |

So with `asc` the unrated books are **first**, and with `desc` they are **last**. For a reader, the second case is the useful one (best books first), but in the first case the first page shows only books without a rating. I kept the behaviour of MongoDB and I did not hide it, because filtering the unrated books out would change the number of results, and the user may want to see them. The server sorts by `rating` and then by `_id`, so books with the same rating (or with no rating) always come in the same order and the pages do not repeat or skip a book.

## Challenges

1. **The server restarted by itself and requests came back empty.** The project is inside a OneDrive folder. While I collected the evidence, `node --watch` restarted the server again and again (it also watches the files of `node_modules`), and some curl requests got no answer. I used `npm start` (without watch) while I collected the evidence and ran the experiments, and `npm run dev` only for normal development.
2. **JSON in PowerShell.** Writing JSON directly in the command line lost the double quotes. I wrote the body in a file (`body.json`, ignored by git) and sent it with `curl.exe --data-binary @body.json`.
3. **The rating rule and the update validators.** The rule that a book can have a rating only when `read` is `true` did not work as I expected with `findByIdAndUpdate` and `runValidators: true`: the validator has no document (`this`), so it refused a valid rating for a book that was already read. With no options the update skipped the validators completely. The solution was to find the document, change the fields and call `save()`, which validates the whole document (see the answer to question 3).
4. **Indexes after `docker compose down -v`.** This command deletes the volume, so the data **and** the indexes are gone, and the unique index of the books did not exist until the server was started again (`Model.init()` builds the indexes). I restart the server and then run `npm run seed`.
5. **Stable paging.** Sorting only by `rating`, `year` or `title` gives an undefined order for equal values, so a book could appear on two pages. Adding `_id` as the last sort key fixed it.
6. **Errors of the database as HTTP codes.** A duplicate book is a `MongoServerError` with code `11000`, an invalid id is a `CastError`, and a wrong field is a `ValidationError`. One helper, `handleDbError`, turns them into `409`, `400` and `400` with details, so the routes stay short.
7. **`lean()` and the `id` field.** `lean()` skipped the `toJSON` transform and the responses had `_id` and `__v` instead of `id`, so the routes use documents (see the self-study notes).
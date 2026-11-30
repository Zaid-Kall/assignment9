import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import Author from "./models/Author.js";
import Book from "./models/Book.js";

const PORT = process.env.PORT || 3000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:5173";
const MONGODB_URI =
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/readinglist";

const app = express();

// Log every request
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.originalUrl}`);
  next();
});

app.use(cors({ origin: CLIENT_ORIGIN, exposedHeaders: ["X-Total-Count", "Location"] }));
app.use(express.json());

// ---------- helpers ----------

// ONE place that translates database errors into HTTP answers.
// Known errors get an answer here; anything else goes to the error middleware (500).
function handleDbError(err, res, next) {
  if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({ error: "Validation failed", details });
  }
  if (err instanceof mongoose.Error.CastError) {
    const message =
      err.path === "_id" ? "Invalid id" : `${err.path} has an invalid value`;
    return res.status(400).json({ error: message });
  }
  if (err.code === 11000) {
    const fields = Object.keys(err.keyValue ?? {}).join(" and ");
    return res
      .status(409)
      .json({ error: `A record with the same ${fields} already exists` });
  }
  next(err);
}

// ---------- authors ----------

app.get("/api/authors", async (req, res, next) => {
  try {
    const authors = await Author.find().sort({ name: 1 });
    res.json(authors);
  } catch (err) {
    handleDbError(err, res, next);
  }
});

app.get("/api/authors/:id", async (req, res, next) => {
  try {
    const author = await Author.findById(req.params.id);
    if (!author) return res.status(404).json({ error: "Author not found" });
    res.json(author);
  } catch (err) {
    handleDbError(err, res, next);
  }
});
// Copies only the listed fields: unknown fields (and any id) are ignored
function pickFields(body, fields) {
  const picked = {};
  for (const field of fields) {
    if (body[field] !== undefined) picked[field] = body[field];
  }
  return picked;
}

function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

app.post("/api/authors", async (req, res, next) => {
  try {
    if (!isPlainObject(req.body)) {
      return res.status(400).json({ error: "Request body must be a JSON object" });
    }
    const author = await Author.create(pickFields(req.body, ["name", "born"]));
    res.status(201).location(`/api/authors/${author.id}`).json(author);
  } catch (err) {
    handleDbError(err, res, next);
  }
});
app.patch("/api/authors/:id", async (req, res, next) => {
  try {
    if (!isPlainObject(req.body)) {
      return res.status(400).json({ error: "Request body must be a JSON object" });
    }
    // find -> change -> save(), so the schema validates the whole author
    const author = await Author.findById(req.params.id);
    if (!author) return res.status(404).json({ error: "Author not found" });
    author.set(pickFields(req.body, ["name", "born"]));
    await author.save();
    res.json(author);
  } catch (err) {
    handleDbError(err, res, next);
  }
});
// ---------- books ----------

const BOOK_FIELDS = ["title", "author", "year", "genre", "read", "rating", "tags"];

// Returns an error message when the author id is not the id of an existing
// author, or null when it is fine. A missing author is left to the schema,
// whose "required" rule reports it.
async function checkAuthor(authorId) {
  if (authorId === undefined) return null;
  if (
    !mongoose.isObjectIdOrHexString(authorId) ||
    !(await Author.exists({ _id: authorId }))
  ) {
    return "author must be the id of an existing author";
  }
  return null;
}

app.post("/api/books", async (req, res, next) => {
  try {
    if (!isPlainObject(req.body)) {
      return res.status(400).json({ error: "Request body must be a JSON object" });
    }
    const data = pickFields(req.body, BOOK_FIELDS);

    const authorError = await checkAuthor(data.author);
    if (authorError) return res.status(400).json({ error: authorError });

    const book = await Book.create(data);
    await book.populate("author", "name");
    res.status(201).location(`/api/books/${book.id}`).json(book);
  } catch (err) {
    handleDbError(err, res, next);
  }
});

app.get("/api/books/:id", async (req, res, next) => {
  try {
    const book = await Book.findById(req.params.id).populate("author", "name");
    if (!book) return res.status(404).json({ error: "Book not found" });
    res.json(book);
  } catch (err) {
    handleDbError(err, res, next);
  }
});
// PUT replaces the whole book: optional fields that are omitted go back to their defaults
app.put("/api/books/:id", async (req, res, next) => {
  try {
    if (!isPlainObject(req.body)) {
      return res.status(400).json({ error: "Request body must be a JSON object" });
    }
    const data = pickFields(req.body, BOOK_FIELDS);

    const book = await Book.findById(req.params.id);
    if (!book) return res.status(404).json({ error: "Book not found" });

    const authorError = await checkAuthor(data.author);
    if (authorError) return res.status(400).json({ error: authorError });

    // find -> change -> save(): the schema validates the whole book
    book.set({
      title: data.title,
      author: data.author,
      year: data.year,
      genre: data.genre ?? "other",
      read: data.read ?? false,
      rating: data.rating ?? null,
      tags: data.tags ?? [],
    });
    await book.save();
    await book.populate("author", "name");
    res.json(book);
  } catch (err) {
    handleDbError(err, res, next);
  }
});

// PATCH changes only the fields that were sent
app.patch("/api/books/:id", async (req, res, next) => {
  try {
    if (!isPlainObject(req.body)) {
      return res.status(400).json({ error: "Request body must be a JSON object" });
    }
    const data = pickFields(req.body, BOOK_FIELDS);

    const book = await Book.findById(req.params.id);
    if (!book) return res.status(404).json({ error: "Book not found" });

    const authorError = await checkAuthor(data.author);
    if (authorError) return res.status(400).json({ error: authorError });

    book.set(data);
    await book.save();
    await book.populate("author", "name");
    res.json(book);
  } catch (err) {
    handleDbError(err, res, next);
  }
});
app.delete("/api/authors/:id", async (req, res, next) => {
  try {
    const author = await Author.findById(req.params.id);
    if (!author) return res.status(404).json({ error: "Author not found" });

    // MongoDB will not protect this for us, so we check by hand
    const bookCount = await Book.countDocuments({ author: author._id });
    if (bookCount > 0) {
      return res.status(409).json({
        error: `Cannot delete this author: ${bookCount} book(s) still belong to them`,
      });
    }

    await author.deleteOne();
    res.status(204).end();
  } catch (err) {
    handleDbError(err, res, next);
  }
});
app.delete("/api/books/:id", async (req, res, next) => {
  try {
    const book = await Book.findByIdAndDelete(req.params.id);
    if (!book) return res.status(404).json({ error: "Book not found" });
    res.status(204).end();
  } catch (err) {
    handleDbError(err, res, next);
  }
});
// ---- more routes will be added here ----

// Anything that matched no route
app.use((req, res) => {
  res.status(404).json({ error: "Not found" });
});

// Error middleware: it must have 4 parameters
app.use((err, req, res, next) => {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Request body is not valid JSON" });
  }
  if (err.type === "entity.too.large") {
    return res.status(413).json({ error: "Request body is too large" });
  }
  console.error(err);
  res.status(500).json({ error: "Something went wrong" });
});

// Connect to MongoDB first, and only then start listening
async function start() {
  try {
    await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 3000 });
    // Make sure the indexes (including the unique ones) are built
    await Promise.all([Author.init(), Book.init()]);
  } catch (err) {
    console.error(`Could not connect to MongoDB: ${err.message}`);
    process.exit(1);
  }

  app.listen(PORT, () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

start();
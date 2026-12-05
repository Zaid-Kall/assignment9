import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import Author from "./models/Author.js";
import Book, { GENRES } from "./models/Book.js";
import { requestLogger } from "./middleware/requestLogger.js";
import { validateId } from "./middleware/validateId.js";
import { requireAuth, requireRole } from "./middleware/auth.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import User from "./models/User.js";
const PORT = process.env.PORT || 3000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:5173";
const MONGODB_URI =
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/readinglist";

  const JWT_SECRET = process.env.JWT_SECRET;

// The server must not start with a missing or weak secret
if (!JWT_SECRET || JWT_SECRET.length < 32) {
  console.error(
    "JWT_SECRET is missing or shorter than 32 characters. Set it in server/.env and start again."
  );
  process.exit(1);
}

const app = express();

// Log every request when its response is finished
app.use(requestLogger);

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
// ---------- authentication (public routes) ----------

const BCRYPT_COST = 12;

app.post("/api/auth/register", async (req, res, next) => {
  try {
    if (!isPlainObject(req.body)) {
      return res.status(400).json({ error: "Request body must be a JSON object" });
    }
    // Only email and password are read: a "role" (or any other field) is ignored
    const { email, password } = req.body;

    const errors = [];
    if (typeof email !== "string") errors.push("email must be a string");
    if (typeof password !== "string") {
      errors.push("password must be a string");
    } else if (password.length < 8) {
      errors.push("password must have at least 8 characters");
    } else if (Buffer.byteLength(password, "utf8") > 72) {
      // bcrypt only uses the first 72 bytes of a password
      errors.push("password must not be longer than 72 bytes");
    }
    if (errors.length > 0) {
      return res.status(400).json({ error: "Validation failed", details: errors });
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
    // the role is never taken from the request: the schema default is "user"
    const user = await User.create({ email, passwordHash });
    res.status(201).json(user);
  } catch (err) {
    // a duplicate email is a MongoServerError 11000 from the unique index -> 409
    handleDbError(err, res, next);
  }
});
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "1h";

// The hash of a password nobody knows. It is compared when the email does not
// exist, so an unknown email takes about as long as a wrong password.
const DUMMY_HASH = await bcrypt.hash("a password nobody has", BCRYPT_COST);

app.post("/api/auth/login", async (req, res, next) => {
  try {
    if (!isPlainObject(req.body)) {
      return res.status(400).json({ error: "Request body must be a JSON object" });
    }
    const { email, password } = req.body;
    if (typeof email !== "string" || typeof password !== "string") {
      return res
        .status(400)
        .json({ error: "email and password must be strings" });
    }

    // the hash is excluded from queries by default, so it is asked for here
    const user = await User.findOne({
      email: email.trim().toLowerCase(),
    }).select("+passwordHash");

    const passwordIsRight = await bcrypt.compare(
      password,
      user ? user.passwordHash : DUMMY_HASH
    );

    // same status, same message and same header for both failures
    if (!user || !passwordIsRight) {
      res.set("WWW-Authenticate", "Bearer");
      return res.status(401).json({ error: "Invalid email or password" });
    }

    // the token carries only the user's id (sub) and the role
    const token = jwt.sign({ sub: user.id, role: user.role }, JWT_SECRET, {
      algorithm: "HS256",
      expiresIn: JWT_EXPIRES_IN,
    });
    res.json({ token, user });
  } catch (err) {
    handleDbError(err, res, next);
  }
});
// ---------- everything below this line needs a valid token ----------
// requireAuth is applied to path prefixes, so a route added later under
// one of them is protected automatically. The public routes above stay open.

app.use("/api/me", requireAuth);
app.use("/api/books", requireAuth);
app.use("/api/authors", requireAuth);
app.use("/api/stats", requireAuth);

app.get("/api/me", (req, res) => {
  res.json(req.user);
});
// Every route with an :id checks the id first (all methods, all paths below it)
app.use("/api/authors/:id", validateId);
app.use("/api/books/:id", validateId);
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
app.patch("/api/authors/:id",requireRole("admin"), async (req, res, next) => {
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

    const book = await Book.create({ ...data, owner: req.user._id });
    await book.populate("author", "name");
    res.status(201).location(`/api/books/${book.id}`).json(book);
  } catch (err) {
    handleDbError(err, res, next);
  }
});

app.get("/api/books/:id", async (req, res, next) => {
  try {
    const book = await Book.findOne({ _id: req.params.id, owner: req.user._id }).populate("author", "name");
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

    const book = await Book.findOne({ _id: req.params.id, owner: req.user._id });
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

    const book = await Book.findOne({ _id: req.params.id, owner: req.user._id });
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
app.delete("/api/authors/:id",requireRole("admin"), async (req, res, next) => {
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
    const book = await Book.findOneAndDelete({ _id: req.params.id, owner: req.user._id });
    if (!book) return res.status(404).json({ error: "Book not found" });
    res.status(204).end();
  } catch (err) {
    handleDbError(err, res, next);
  }
});
// ---------- list of books: filters, sorting, paging ----------

const SORT_FIELDS = ["title", "year", "rating", "createdAt"];

// Escapes the characters that have a special meaning inside a regular expression
function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Reads and checks the query string.
// Returns { errors } or { filter, sort, limit, page }.
function parseBookQuery(query) {
  const errors = [];

  // A repeated parameter (?genre=a&genre=b) arrives as an array: that is an error
  const single = (name) => {
    const value = query[name];
    if (value === undefined) return undefined;
    if (typeof value !== "string") {
      errors.push(`${name} must be a single value`);
      return undefined;
    }
    return value;
  };

  const genre = single("genre");
  const read = single("read");
  const author = single("author");
  const tag = single("tag");
  const q = single("q");
  const sort = single("sort") ?? "createdAt";
  const order = single("order") ?? "asc";
  const limitText = single("limit");
  const pageText = single("page");

  if (genre !== undefined && !GENRES.includes(genre)) {
    errors.push(`genre must be one of: ${GENRES.join(", ")}`);
  }
  if (read !== undefined && read !== "true" && read !== "false") {
    errors.push("read must be true or false");
  }
  if (author !== undefined && !mongoose.isObjectIdOrHexString(author)) {
    errors.push("author must be a valid author id");
  }
  if (!SORT_FIELDS.includes(sort)) {
    errors.push(`sort must be one of: ${SORT_FIELDS.join(", ")}`);
  }
  if (order !== "asc" && order !== "desc") {
    errors.push("order must be asc or desc");
  }

  const toInt = (text, name, min, max, fallback) => {
    if (text === undefined) return fallback;
    if (!/^\d+$/.test(text) || Number(text) < min || Number(text) > max) {
      errors.push(`${name} must be an integer between ${min} and ${max}`);
      return fallback;
    }
    return Number(text);
  };
  const limit = toInt(limitText, "limit", 1, 50, 10);
  const page = toInt(pageText, "page", 1, 1000000, 1);

  if (errors.length > 0) return { errors };

  const filter = {};
  if (genre !== undefined) filter.genre = genre;
  if (read !== undefined) filter.read = read === "true";
  if (author !== undefined) filter.author = author;
  if (tag !== undefined && tag.trim() !== "") {
    filter.tags = tag.trim().toLowerCase();
  }
  if (q !== undefined && q.trim() !== "") {
    filter.title = { $regex: escapeRegex(q.trim()), $options: "i" };
  }

  // _id is a second sort key, so books with the same value keep a stable order between pages
  const direction = order === "asc" ? 1 : -1;
  return { filter, sort: { [sort]: direction, _id: 1 }, limit, page };
}

app.get("/api/books", async (req, res, next) => {
  try {
    const parsed = parseBookQuery(req.query);
    if (parsed.errors) {
      return res
        .status(400)
        .json({ error: "Invalid query", details: parsed.errors });
    }
    const { sort, limit, page } = parsed;
const filter = { ...parsed.filter, owner: req.user._id };

    // The page and the total count are requested at the same time
    const [books, total] = await Promise.all([
      Book.find(filter)
        .sort(sort)
        .skip((page - 1) * limit)
        .limit(limit)
        .populate("author", "name"),
      Book.countDocuments(filter),
    ]);

    res.set("X-Total-Count", String(total));
    res.json(books);
  } catch (err) {
    handleDbError(err, res, next);
  }
});
// ---------- statistics: computed by the database on every request ----------

app.get("/api/stats", async (req, res, next) => {
  try {
    const [totals, genres] = await Promise.all([
      Book.aggregate([
        { $match: { owner: req.user._id } },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            read: { $sum: { $cond: ["$read", 1, 0] } },
            averageRating: { $avg: "$rating" }, // $avg ignores null ratings
          },
        },
      ]),
      Book.aggregate([{ $match: { owner: req.user._id } },{ $group: { _id: "$genre", count: { $sum: 1 } } }]),
    ]);

    const t = totals[0] ?? { total: 0, read: 0, averageRating: null };

    // only genres that have at least one book appear here
    const byGenre = {};
    for (const g of genres.sort((a, b) => a._id.localeCompare(b._id))) {
      byGenre[g._id] = g.count;
    }

    res.json({
      total: t.total,
      read: t.read,
      unread: t.total - t.read,
      averageRating:
        t.averageRating === null ? null : Math.round(t.averageRating * 100) / 100,
      byGenre,
    });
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
    await Promise.all([Author.init(), Book.init(), User.init()]);
  } catch (err) {
    console.error(`Could not connect to MongoDB: ${err.message}`);
    process.exit(1);
  }

  app.listen(PORT, () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

start();
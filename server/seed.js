import mongoose from "mongoose";
import bcrypt from "bcrypt";
import Author from "./models/Author.js";
import Book from "./models/Book.js";
import User from "./models/User.js";

const MONGODB_URI =
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/readinglist";

const SEED_PASSWORD = process.env.SEED_PASSWORD;

const userData = [
  { email: "alice@example.com", role: "user" },
  { email: "bob@example.com", role: "user" },
  { email: "admin@example.com", role: "admin" },
];

const authorData = [
  { name: "Frank Herbert", born: 1920 },
  { name: "J.R.R. Tolkien", born: 1892 },
  { name: "Stephen Hawking", born: 1942 },
  { name: "Yuval Noah Harari", born: 1976 },
  { name: "Carl Sagan", born: 1934 },
  { name: "George Orwell", born: 1903 },
];

// ownerEmail decides which user owns the book
const bookData = [
  { ownerEmail: "alice@example.com", title: "Dune", authorName: "Frank Herbert", year: 1965, genre: "fiction", read: true, rating: 5, tags: ["sci-fi", "classic"] },
  { ownerEmail: "alice@example.com", title: "The Hobbit", authorName: "J.R.R. Tolkien", year: 1937, genre: "fantasy", read: true, rating: 4, tags: ["classic", "adventure"] },
  { ownerEmail: "alice@example.com", title: "A Brief History of Time", authorName: "Stephen Hawking", year: 1988, genre: "science", read: true, rating: 5, tags: ["physics"] },
  { ownerEmail: "alice@example.com", title: "Sapiens", authorName: "Yuval Noah Harari", year: 2011, genre: "history", read: false },
  { ownerEmail: "alice@example.com", title: "Cosmos", authorName: "Carl Sagan", year: 1980, genre: "science", read: false },
  { ownerEmail: "bob@example.com", title: "Dune", authorName: "Frank Herbert", year: 1965, genre: "fiction", read: false },
  { ownerEmail: "bob@example.com", title: "1984", authorName: "George Orwell", year: 1949, genre: "fiction", read: true, rating: 5, tags: ["classic", "dystopia"] },
  { ownerEmail: "bob@example.com", title: "Animal Farm", authorName: "George Orwell", year: 1945, genre: "fiction", read: false },
  { ownerEmail: "bob@example.com", title: "The Lord of the Rings", authorName: "J.R.R. Tolkien", year: 1954, genre: "fantasy", read: false, tags: ["epic"] },
  { ownerEmail: "bob@example.com", title: "Homo Deus", authorName: "Yuval Noah Harari", year: 2015, genre: "history", read: true, rating: 4 },
];

async function seed() {
  if (!SEED_PASSWORD || SEED_PASSWORD.length < 8) {
    throw new Error("SEED_PASSWORD is missing or shorter than 8 characters (set it in .env)");
  }

  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 3000 });
  await Promise.all([Author.init(), Book.init(), User.init()]);
  await Book.syncIndexes();
  // Empty all three collections first, so the script is safe to run again and again
  await Promise.all([Book.deleteMany({}), Author.deleteMany({}), User.deleteMany({})]);

  // One hash is enough: the three seed users share the same password
  const passwordHash = await bcrypt.hash(SEED_PASSWORD, 12);
  const users = await User.insertMany(
    userData.map((u) => ({ ...u, passwordHash }))
  );
  const userIdByEmail = Object.fromEntries(users.map((u) => [u.email, u._id]));

  const authors = await Author.insertMany(authorData);
  const authorIdByName = Object.fromEntries(authors.map((a) => [a.name, a._id]));

  const books = await Book.insertMany(
    bookData.map(({ ownerEmail, authorName, ...rest }) => ({
      ...rest,
      author: authorIdByName[authorName],
      owner: userIdByEmail[ownerEmail],
    }))
  );

  console.log(
    `Seeded ${users.length} users, ${authors.length} authors and ${books.length} books`
  );
}

seed()
  .catch((err) => {
    console.error(`Seed failed: ${err.message}`);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
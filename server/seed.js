import mongoose from "mongoose";
import Author from "./models/Author.js";
import Book from "./models/Book.js";

const MONGODB_URI =
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/readinglist";

const authorData = [
  { name: "Frank Herbert", born: 1920 },
  { name: "J.R.R. Tolkien", born: 1892 },
  { name: "Stephen Hawking", born: 1942 },
  { name: "Yuval Noah Harari", born: 1976 },
  { name: "Carl Sagan", born: 1934 },
  { name: "George Orwell", born: 1903 },
];

const bookData = [
  { title: "Dune", authorName: "Frank Herbert", year: 1965, genre: "fiction", read: true, rating: 5, tags: ["sci-fi", "classic"] },
  { title: "Dune Messiah", authorName: "Frank Herbert", year: 1969, genre: "fiction", read: false, tags: ["sci-fi"] },
  { title: "The Hobbit", authorName: "J.R.R. Tolkien", year: 1937, genre: "fantasy", read: true, rating: 4, tags: ["classic", "adventure"] },
  { title: "The Lord of the Rings", authorName: "J.R.R. Tolkien", year: 1954, genre: "fantasy", read: false, tags: ["epic"] },
  { title: "A Brief History of Time", authorName: "Stephen Hawking", year: 1988, genre: "science", read: true, rating: 5, tags: ["physics"] },
  { title: "Sapiens", authorName: "Yuval Noah Harari", year: 2011, genre: "history", read: true, rating: 4 },
  { title: "Homo Deus", authorName: "Yuval Noah Harari", year: 2015, genre: "history", read: false },
  { title: "Cosmos", authorName: "Carl Sagan", year: 1980, genre: "science", read: false },
  { title: "1984", authorName: "George Orwell", year: 1949, genre: "fiction", read: true, rating: 5, tags: ["classic", "dystopia"] },
  { title: "Animal Farm", authorName: "George Orwell", year: 1945, genre: "fiction", read: false },
];

async function seed() {
  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 3000 });
  await Promise.all([Author.init(), Book.init()]);

  // Empty both collections first, so the script is safe to run again and again
  await Promise.all([Book.deleteMany({}), Author.deleteMany({})]);

  const authors = await Author.insertMany(authorData);
  const idByName = Object.fromEntries(authors.map((a) => [a.name, a._id]));

  const books = await Book.insertMany(
    bookData.map(({ authorName, ...rest }) => ({
      ...rest,
      author: idByName[authorName],
    }))
  );

  console.log(`Seeded ${authors.length} authors and ${books.length} books`);
}

seed()
  .catch((err) => {
    console.error(`Seed failed: ${err.message}`);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
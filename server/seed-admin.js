import mongoose from "mongoose";
import bcrypt from "bcrypt";
import User from "./models/User.js";

const MONGODB_URI =
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/readinglist";

const email = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;

async function seedAdmin() {
  if (!email || !password) {
    throw new Error("ADMIN_EMAIL and ADMIN_PASSWORD must be set in .env");
  }
  if (password.length < 8 || Buffer.byteLength(password, "utf8") > 72) {
    throw new Error("ADMIN_PASSWORD must be 8 to 72 bytes long");
  }

  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 3000 });
  await User.init();

  const passwordHash = await bcrypt.hash(password, 12);

  // Creates the admin, or replaces the password and role of the same email
  await User.findOneAndUpdate(
    { email },
    { email, passwordHash, role: "admin" },
    { upsert: true, runValidators: true, setDefaultsOnInsert: true }
  );

  console.log(`Admin ready: ${email}`);
}

seedAdmin()
  .catch((err) => {
    console.error(`Seed admin failed: ${err.message}`);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
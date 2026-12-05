import mongoose from "mongoose";
import { cleanJSON } from "./toJSON.js";

export const GENRES = ["fiction", "non-fiction", "science", "history", "fantasy", "other"];

const currentYear = new Date().getFullYear();

const bookSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "title is required"],
      trim: true,
      minLength: [1, "title must be 1 to 100 characters"],
      maxLength: [100, "title must be 1 to 100 characters"],
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Author",
      required: [true, "author is required"],
    },
    // The user who owns the book. The server sets it from the token, never from the request.
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "owner is required"],
    },
    year: {
      type: Number,
      required: [true, "year is required"],
      min: [1000, "year must be an integer between 1000 and the current year"],
      max: [currentYear, "year must be an integer between 1000 and the current year"],
      validate: {
        validator: Number.isInteger,
        message: "year must be an integer",
      },
    },
    genre: {
      type: String,
      enum: {
        values: GENRES,
        message: `genre must be one of: ${GENRES.join(", ")}`,
      },
      default: "other",
    },
    read: {
      type: Boolean,
      default: false,
    },
    rating: {
      type: Number,
      default: null,
      min: [1, "rating must be an integer from 1 to 5"],
      max: [5, "rating must be an integer from 1 to 5"],
      validate: [
        {
          validator: (value) => value === null || Number.isInteger(value),
          message: "rating must be an integer from 1 to 5",
        },
        {
          // a rating is allowed only when the book is read
          validator: function (value) {
            return value === null || value === undefined || this.read === true;
          },
          message: "rating is allowed only when read is true",
        },
      ],
    },
    tags: {
      type: [
        {
          type: String,
          trim: true,
          lowercase: true,
          minLength: [1, "each tag must be 1 to 20 characters"],
          maxLength: [20, "each tag must be 1 to 20 characters"],
        },
      ],
      default: [],
      validate: {
        validator: (value) => value.length <= 5,
        message: "a book can have at most 5 tags",
      },
    },
  },
  {
    timestamps: true,
    toJSON: { transform: cleanJSON },
  }
);

// The same title (any letter case) and the same author cannot exist twice FOR THE SAME OWNER.
// Two different users may have the same book.
// collation strength 2 makes the comparison case-insensitive.
bookSchema.index(
  { owner: 1, author: 1, title: 1 },
  { unique: true, collation: { locale: "en", strength: 2 } }
);

export default mongoose.model("Book", bookSchema);
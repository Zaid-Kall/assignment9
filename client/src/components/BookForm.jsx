import { useState } from "react";
import { GENRES } from "../constants.js";

function BookForm({ book, authors, authorsError, onSubmit, onCancel }) {
  const [title, setTitle] = useState(book?.title ?? "");
  const [authorId, setAuthorId] = useState(book?.author?.id ?? "");
  const [year, setYear] = useState(book?.year ?? "");
  const [genre, setGenre] = useState(book?.genre ?? "other");
  const [read, setRead] = useState(book?.read ?? false);
  const [rating, setRating] = useState(book?.rating ?? "");
  const [tagsText, setTagsText] = useState(book?.tags ? book.tags.join(", ") : "");
  const [errors, setErrors] = useState([]);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (saving) return;

    setErrors([]);
    setSaving(true);

    const payload = {
      title: title.trim(),
      author: authorId,
      year: year === "" ? undefined : Number(year),
      genre,
      read,
      rating: read && rating !== "" ? Number(rating) : null,
      tags: tagsText
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
    };

    try {
      await onSubmit(payload);
    } catch (err) {
      // Show every message of a 400 response, or the single error message
      setErrors(err.details && err.details.length > 0 ? err.details : [err.message]);
      setSaving(false);
    }
  }

  return (
    <form className="book-form" onSubmit={handleSubmit}>
      <h2>{book ? "Edit book" : "Add book"}</h2>

      {authorsError && <p className="message error">Could not load authors: {authorsError}</p>}

      <label>
        Title
        <input value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>

      <label>
        Author
        <select value={authorId} onChange={(e) => setAuthorId(e.target.value)}>
          <option value="">Choose an author</option>
          {authors.map((author) => (
            <option key={author.id} value={author.id}>
              {author.name}
            </option>
          ))}
        </select>
      </label>

      <label>
        Year
        <input type="number" value={year} onChange={(e) => setYear(e.target.value)} />
      </label>

      <label>
        Genre
        <select value={genre} onChange={(e) => setGenre(e.target.value)}>
          {GENRES.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
      </label>

      <label>
        Tags (separated by commas)
        <input
          value={tagsText}
          placeholder="sci-fi, classic"
          onChange={(e) => setTagsText(e.target.value)}
        />
      </label>

      <label className="checkbox">
        <input type="checkbox" checked={read} onChange={(e) => setRead(e.target.checked)} />
        Already read
      </label>

      {read && (
        <label>
          Rating
          <select value={rating} onChange={(e) => setRating(e.target.value)}>
            <option value="">No rating</option>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      )}

      {errors.length > 0 && (
        <ul className="form-errors" role="alert">
          {errors.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      )}

      <div className="form-actions">
        <button type="submit" disabled={saving}>
          {saving ? "Saving..." : "Save"}
        </button>
        <button type="button" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export default BookForm;
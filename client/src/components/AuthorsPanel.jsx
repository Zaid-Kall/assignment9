import { useState } from "react";
import { createAuthor, deleteAuthor } from "../api/authors.js";
import { useAuth } from "../useAuth.js";

function AuthorsPanel({ authors, onChanged }) {
  const { user } = useAuth();
  // Only a mirror of the server's rule: the server still answers 403 to anyone else
  const isAdmin = user?.role === "admin";

  const [name, setName] = useState("");
  const [born, setBorn] = useState("");
  const [errors, setErrors] = useState([]);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState("");
  const [deleteError, setDeleteError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    if (saving) return;

    setErrors([]);
    setSaving(true);

    try {
      await createAuthor({
        name: name.trim(),
        born: born === "" ? undefined : Number(born),
      });
      setName("");
      setBorn("");
      onChanged();
    } catch (err) {
      setErrors(err.details && err.details.length > 0 ? err.details : [err.message]);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(author) {
    if (!window.confirm(`Delete the author "${author.name}"?`)) return;

    setDeleteError("");
    setDeletingId(author.id);

    try {
      await deleteAuthor(author.id);
      onChanged();
    } catch (err) {
      // For example the 409 message (the author still has books) or the 403 message
      setDeleteError(err.message);
    } finally {
      setDeletingId("");
    }
  }

  return (
    <details className="authors-panel">
      <summary>Authors ({authors.length})</summary>

      <form className="book-form" onSubmit={handleSubmit}>
        <h2>Add author</h2>

        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>

        <label>
          Born (year)
          <input type="number" value={born} onChange={(e) => setBorn(e.target.value)} />
        </label>

        {errors.length > 0 && (
          <ul className="form-errors" role="alert">
            {errors.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        )}

        <div className="form-actions">
          <button type="submit" disabled={saving}>
            {saving ? "Saving..." : "Add author"}
          </button>
        </div>
      </form>

      {deleteError && (
        <p className="message error" role="alert">
          {deleteError}
        </p>
      )}

      <ul className="book-list">
        {authors.map((author) => (
          <li key={author.id} className="book">
            <div>
              <h2>{author.name}</h2>
              <p className="meta">{author.born ? `Born ${author.born}` : "Birth year unknown"}</p>
            </div>
            {isAdmin && (
              <div className="status">
                <button
                  type="button"
                  className="danger"
                  disabled={deletingId === author.id}
                  onClick={() => handleDelete(author)}
                >
                  {deletingId === author.id ? "Deleting..." : "Delete"}
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}

export default AuthorsPanel;
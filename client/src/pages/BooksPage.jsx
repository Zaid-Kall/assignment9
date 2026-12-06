import { useEffect, useState } from "react";
import { listAuthors } from "../api/authors.js";
import { createBook, deleteBook, listBooks, replaceBook, updateBook } from "../api/books.js";
import AuthorsPanel from "../components/AuthorsPanel.jsx";
import BookControls from "../components/BookControls.jsx";
import BookForm from "../components/BookForm.jsx";
import BookList from "../components/BookList.jsx";
import StatsPanel from "../components/StatsPanel.jsx";
import { useAuth } from "../useAuth.js";
import "../App.css";

const PAGE_SIZE = 5;
const initialFilters = { q: "", author: "", genre: "", read: "", sort: "", order: "asc" };

function BooksPage() {
  const { user, logout } = useAuth();
  const [filters, setFilters] = useState(initialFilters);
  const [debouncedQ, setDebouncedQ] = useState("");
  const [page, setPage] = useState(1);
  const [reloadCount, setReloadCount] = useState(0);
  const [form, setForm] = useState(null);
  const [actionError, setActionError] = useState("");
  const [result, setResult] = useState({ key: "", items: [], total: 0, error: "" });
  const [authors, setAuthors] = useState([]);
  const [authorsError, setAuthorsError] = useState("");
  const [authorsVersion, setAuthorsVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    listAuthors(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setAuthors(data);
          setAuthorsError("");
        }
      })
      .catch((err) => {
        if (err.name === "AbortError") return;
        setAuthorsError(err.message);
      });

    return () => controller.abort();
  }, [authorsVersion]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQ(filters.q.trim()), 300);
    return () => clearTimeout(timer);
  }, [filters.q]);

  const { author, genre, read, sort, order } = filters;
  const requestKey = [debouncedQ, author, genre, read, sort, order, page, reloadCount].join("|");

  useEffect(() => {
    // Cleanup aborts the previous request, so an old response never overwrites a newer one
    const controller = new AbortController();

    listBooks(
      {
        q: debouncedQ,
        author,
        genre,
        read,
        sort,
        order: sort ? order : "",
        page,
        limit: PAGE_SIZE,
      },
      controller.signal
    )
      .then(({ items, total }) => {
        if (controller.signal.aborted) return;

        // After deleting the last book on a page, go back to the last valid page
        if (items.length === 0 && total > 0 && page > 1) {
          setPage(Math.ceil(total / PAGE_SIZE));
          return;
        }

        setResult({ key: requestKey, items, total, error: "" });
      })
      .catch((err) => {
        if (err.name === "AbortError") return;
        setResult({ key: requestKey, items: [], total: 0, error: err.message });
      });

    return () => controller.abort();
  }, [requestKey, debouncedQ, author, genre, read, sort, order, page]);

  const loading = result.key !== requestKey;
  const totalPages = Math.max(1, Math.ceil(result.total / PAGE_SIZE));

  function reload() {
    setReloadCount((count) => count + 1);
  }

  async function runAction(action) {
    setActionError("");
    try {
      await action();
      reload();
    } catch (err) {
      setActionError(err.message);
    }
  }

  function handleChange(changes) {
    setFilters((prev) => ({ ...prev, ...changes }));
    setPage(1);
  }

  function handleReset() {
    setFilters(initialFilters);
    setDebouncedQ("");
    setPage(1);
  }

  function handleEdit(book) {
    setForm({ book });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // The screen changes only after the server has confirmed the save
  async function handleSave(payload) {
    if (form.book) {
      await replaceBook(form.book.id, payload);
    } else {
      await createBook(payload);
    }
    setForm(null);
    reload();
  }

  function handleToggleRead(book) {
    const changes = book.read ? { read: false, rating: null } : { read: true };
    runAction(() => updateBook(book.id, changes));
  }

  function handleRate(book, value) {
    runAction(() => updateBook(book.id, { rating: value === "" ? null : Number(value) }));
  }

  function handleDelete(book) {
    if (!window.confirm(`Delete "${book.title}"?`)) return;
    runAction(() => deleteBook(book.id));
  }

  return (
    <main className="app">
      <header className="app-header">
        <h1>Reading List</h1>
        <p>
          {user.email} ({user.role}){" "}
          <button type="button" onClick={logout}>
            Log out
          </button>
        </p>
        {!form && (
          <button type="button" onClick={() => setForm({ book: null })}>
            Add book
          </button>
        )}
      </header>

      {form && (
        <BookForm
          key={form.book ? form.book.id : "new"}
          book={form.book}
          authors={authors}
          authorsError={authorsError}
          onSubmit={handleSave}
          onCancel={() => setForm(null)}
        />
      )}

      <AuthorsPanel authors={authors} onChanged={() => setAuthorsVersion((v) => v + 1)} />

      <StatsPanel refreshKey={reloadCount} />

      <BookControls
        filters={filters}
        authors={authors}
        onChange={handleChange}
        onReset={handleReset}
      />

      {actionError && (
        <p className="message error" role="alert">
          {actionError}
        </p>
      )}

      <BookList
        books={result.items}
        loading={loading}
        error={result.error}
        filtered={Boolean(debouncedQ || author || genre || read)}
        onEdit={handleEdit}
        onRetry={reload}
        onToggleRead={handleToggleRead}
        onRate={handleRate}
        onDelete={handleDelete}
      />

      {!loading && !result.error && result.total > 0 && (
        <nav className="pager">
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </button>
          <span>
            Page {page} of {totalPages} ({result.total} {result.total === 1 ? "book" : "books"})
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </button>
        </nav>
      )}
    </main>
  );
}

export default BooksPage;
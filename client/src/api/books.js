import { buildQuery, request } from "./request.js";

export async function listBooks(params = {}, signal) {
  const { data, response } = await request(`/api/books${buildQuery(params)}`, { signal });
  const total = Number(response.headers.get("X-Total-Count") ?? data.length);
  return { items: data, total };
}

export async function getStats(signal) {
  const { data } = await request("/api/stats", { signal });
  return data;
}

export async function createBook(book) {
  const { data } = await request("/api/books", { method: "POST", body: book });
  return data;
}

export async function replaceBook(id, book) {
  const { data } = await request(`/api/books/${id}`, { method: "PUT", body: book });
  return data;
}

export async function updateBook(id, changes) {
  const { data } = await request(`/api/books/${id}`, { method: "PATCH", body: changes });
  return data;
}

export async function deleteBook(id) {
  await request(`/api/books/${id}`, { method: "DELETE" });
}
import { request } from "./request.js";

export async function listAuthors(signal) {
  const { data } = await request("/api/authors", { signal });
  return data;
}

export async function createAuthor(author) {
  const { data } = await request("/api/authors", { method: "POST", body: author });
  return data;
}

export async function deleteAuthor(id) {
  await request(`/api/authors/${id}`, { method: "DELETE" });
}
import { request } from "./request.js";

// POST /api/auth/register -> the new user (no hash)
export async function register(email, password) {
  const { data } = await request("/api/auth/register", {
    method: "POST",
    body: { email, password },
  });
  return data;
}

// POST /api/auth/login -> { token, user }
export async function login(email, password) {
  const { data } = await request("/api/auth/login", {
    method: "POST",
    body: { email, password },
  });
  return data;
}

// GET /api/me -> the user the token belongs to
export async function fetchMe(signal) {
  const { data } = await request("/api/me", { signal });
  return data.user ?? data;
}
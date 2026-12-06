const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3000";

// The session lives in AuthContext; this module only keeps a copy of the token
// and a function to call when the server rejects it.
let currentToken = null;
let unauthorizedHandler = null;

export function setToken(token) {
  currentToken = token;
}

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

export class ApiError extends Error {
  constructor(message, details = [], status = 0) {
    super(message);
    this.name = "ApiError";
    this.details = details;
    this.status = status;
  }
}

export async function request(path, { method = "GET", body, signal } = {}) {
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const tokenSent = Boolean(currentToken);
  if (tokenSent) headers.Authorization = `Bearer ${currentToken}`;

  const options = { method, signal, headers };
  if (body !== undefined) options.body = JSON.stringify(body);

  let response;
  try {
    response = await fetch(`${API_URL}${path}`, options);
  } catch (err) {
    if (err.name === "AbortError") throw err;
    throw new ApiError("Cannot reach the server. Is it running?");
  }

  if (response.status === 204) return { data: null, response };

  let data = null;
  try {
    data = await response.json();
  } catch (err) {
    if (err.name === "AbortError") throw err;
  }

  if (!response.ok) {
    // A 401 for a token we sent means the session is over (expired or invalid).
    // A 401 without a token (a wrong password at login) must not log anyone out.
    if (response.status === 401 && tokenSent && unauthorizedHandler) {
      unauthorizedHandler();
    }
    throw new ApiError(
      data?.error || `Request failed with status ${response.status}`,
      Array.isArray(data?.details) ? data.details : [],
      response.status
    );
  }

  return { data, response };
}

export function buildQuery(params = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== "" && value !== undefined && value !== null) {
      query.set(key, String(value));
    }
  }
  const text = query.toString();
  return text ? `?${text}` : "";
}
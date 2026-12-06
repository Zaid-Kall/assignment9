import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import { AuthContext } from "./useAuth.js";
import {
  login as apiLogin,
  register as apiRegister,
  fetchMe,
} from "./api/auth.js";
import { setToken, setUnauthorizedHandler } from "./api/request.js";

const STORAGE_KEY = "readingList.session";
const EXPIRED_MESSAGE = "Your session has expired. Please log in again.";

// Only the token and the user object are ever stored (never the password)
function loadSession() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw);
    if (
      typeof saved?.token === "string" &&
      saved.user &&
      typeof saved.user === "object"
    ) {
      return { token: saved.token, user: saved.user };
    }
  } catch {
    // unreadable storage: start without a session
  }
  return null;
}

export function AuthProvider({ children }) {
  // The token is given to the request helper while the state is created,
  // so it is ready before the first request of a reloaded page.
  const [session, setSession] = useState(() => {
    const saved = loadSession();
    setToken(saved ? saved.token : null);
    return saved;
  });
  const [notice, setNotice] = useState("");

  const endSession = useCallback((message) => {
    setToken(null);
    setSession(null);
    setNotice(message);
  }, []);

  const logout = useCallback(() => endSession(""), [endSession]);

  // A layout effect runs before the passive effects of the child components,
  // so the handler exists before the first request is sent.
  useLayoutEffect(() => {
    setUnauthorizedHandler(() => endSession(EXPIRED_MESSAGE));
    return () => setUnauthorizedHandler(null);
  }, [endSession]);

  // Keep localStorage in step with the session
  useEffect(() => {
    try {
      if (session) {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ token: session.token, user: session.user })
        );
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // storage may be unavailable
    }
  }, [session]);

  // Refresh the user (for example a changed role) and detect a dead token
  const token = session?.token;
  useEffect(() => {
    if (!token) return undefined;
    const controller = new AbortController();
    fetchMe(controller.signal)
      .then((user) =>
        setSession((prev) =>
          prev && prev.token === token ? { token, user } : prev
        )
      )
      .catch(() => {
        // a 401 is already handled by the request helper
      });
    return () => controller.abort();
  }, [token]);

  const login = useCallback(async (email, password) => {
    const { token: newToken, user } = await apiLogin(email, password);
    setToken(newToken);
    setNotice("");
    setSession({ token: newToken, user });
    return user;
  }, []);

  const register = useCallback(
    async (email, password) => {
      await apiRegister(email, password);
      return login(email, password);
    },
    [login]
  );

  const clearNotice = useCallback(() => setNotice(""), []);

  const value = useMemo(
    () => ({
      user: session?.user ?? null,
      token: session?.token ?? null,
      notice,
      clearNotice,
      login,
      register,
      logout,
    }),
    [session, notice, clearNotice, login, register, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
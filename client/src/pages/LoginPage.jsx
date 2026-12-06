import { useState } from "react";
import { Navigate, useLocation } from "react-router";
import { useAuth } from "../useAuth.js";

export default function LoginPage() {
  const { user, notice, clearNotice, login, register } = useAuth();
  const location = useLocation();
  // ProtectedRoute remembers the page the visitor asked for
  const from = location.state?.from?.pathname || "/";

  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  // Already signed in (or just signed in): go back to the requested page
  if (user) return <Navigate to={from} replace />;

  const isLogin = mode === "login";

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    clearNotice();
    setPending(true);
    try {
      if (isLogin) {
        await login(email, password);
      } else {
        await register(email, password);
      }
    } catch (err) {
      setError(err.message);
      setPending(false);
    }
  }

  function switchMode() {
    setMode(isLogin ? "register" : "login");
    setError("");
    clearNotice();
  }

  return (
    <main className="login-page">
      <h1>{isLogin ? "Log in" : "Create an account"}</h1>

      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}

      <form onSubmit={handleSubmit}>
        <label>
          Email
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            required
          />
        </label>

        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete={isLogin ? "current-password" : "new-password"}
            required
          />
        </label>

        <button type="submit" disabled={pending}>
          {pending ? "Please wait..." : isLogin ? "Log in" : "Register"}
        </button>
      </form>

      <p>
        {isLogin ? "No account yet?" : "Already registered?"}{" "}
        <button type="button" onClick={switchMode} disabled={pending}>
          {isLogin ? "Create an account" : "Log in"}
        </button>
      </p>
    </main>
  );
}
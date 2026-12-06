import { Navigate, Outlet, useLocation } from "react-router";
import { useAuth } from "./useAuth.js";

// Visitors without a session are sent to the login page. The page they asked
// for is passed along, so the login page can bring them back after logging in.
export default function ProtectedRoute({ children }) {
  const { user } = useAuth();
  const location = useLocation();

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return children ?? <Outlet />;
}
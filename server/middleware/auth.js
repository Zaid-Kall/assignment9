import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import User from "../models/User.js";

// Every failure that is the client's fault ends here: same status, same
// generic message, and the header that tells the client how to authenticate.
function unauthorized(res) {
  res.set("WWW-Authenticate", "Bearer");
  return res.status(401).json({ error: "Authentication required" });
}

export async function requireAuth(req, res, next) {
  try {
    const header = req.get("Authorization");
    if (typeof header !== "string") return unauthorized(res);

    const parts = header.split(" ");
    if (parts.length !== 2 || parts[0].toLowerCase() !== "bearer" || !parts[1]) {
      return unauthorized(res);
    }

    let payload;
    try {
      // the algorithm is pinned: a token signed any other way is refused
      payload = jwt.verify(parts[1], process.env.JWT_SECRET, {
        algorithms: ["HS256"],
      });
    } catch (err) {
      // malformed, tampered or expired token (TokenExpiredError is a JsonWebTokenError)
      if (err instanceof jwt.JsonWebTokenError) return unauthorized(res);
      throw err;
    }

    if (!mongoose.isObjectIdOrHexString(payload.sub)) return unauthorized(res);

    // the user is loaded from the database: the role is the current one,
    // and a user who was deleted can no longer use an old token
    const user = await User.findById(payload.sub);
    if (!user) return unauthorized(res);

    req.user = user;
    next();
  } catch (err) {
    // a database error is not the client's fault: the error handler answers 500
    next(err);
  }
}

// requireRole("admin") returns a middleware. It must run after requireAuth.
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return unauthorized(res);
    if (!roles.includes(req.user.role)) {
      return res
        .status(403)
        .json({ error: "You do not have permission to do this" });
    }
    next();
  };
}
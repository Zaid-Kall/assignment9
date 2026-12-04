import mongoose from "mongoose";

// A malformed :id is a 400. A well-formed id that does not exist is left to
// the route, which answers 404.
export function validateId(req, res, next) {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) {
    return res.status(400).json({ error: "Invalid id" });
  }
  next();
}
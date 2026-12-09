import type { RequestHandler } from "express";

// Apply before auth so failed checks cannot be cached either.
export const privateResourceHeaders: RequestHandler = (_request, response, next) => {
  response.setHeader("Cache-Control", "private, no-store");
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.vary("Cookie");
  next();
};

import type { NextFunction, Request, Response } from "express";
import { isUserRegistrationEnabled } from "../../config/auth.config";

// Public, read-only settings the login screen needs before anyone signs in.
export function getPublicSiteSettings(_request: Request, response: Response, next: NextFunction): void {
  try {
    response.setHeader("Cache-Control", "no-store");
    response.json({ success: true, data: { userRegistrationEnabled: isUserRegistrationEnabled() } });
  } catch (error) { next(error); }
}

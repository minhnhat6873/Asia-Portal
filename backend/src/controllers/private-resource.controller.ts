import type { RequestHandler } from "express";
import { privateResourceService, type PrivateResourceName } from "../services/private-resource.service";

export function servePrivateResource(name: PrivateResourceName): RequestHandler {
  return async (_request, response, next) => {
    try {
      const resource = await privateResourceService.read(name);
      response.setHeader("Content-Type", resource.contentType);
      response.setHeader("Content-Disposition", `${resource.disposition}; filename="${resource.filename}"`);
      response.send(resource.body);
    } catch (error) { next(error); }
  };
}

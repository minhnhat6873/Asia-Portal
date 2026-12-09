import { Router } from "express";
import { servePrivateResource } from "../../controllers/private-resource.controller";
import { requirePermissions } from "../../middlewares/auth.middleware";

const router = Router();
// Mounted after the shared admin session check in index.route.ts.
router.get("/employee-template", requirePermissions("employees:create"), servePrivateResource("employeeTemplate"));
export default router;

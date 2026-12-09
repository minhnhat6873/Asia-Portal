import { Router } from "express";
import { servePrivateResource } from "../../controllers/private-resource.controller";
import { privateResourceHeaders } from "../../middlewares/private-resource.middleware";
import { requireUserAuth } from "../../middlewares/user-auth.middleware";

const router = Router();
router.use(privateResourceHeaders, requireUserAuth);
router.get("/email-signature", servePrivateResource("emailSignature"));
export default router;

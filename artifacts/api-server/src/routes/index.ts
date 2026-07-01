import { Router, type IRouter } from "express";
import healthRouter from "./health";
import trucksRouter from "./trucks";
import bundlesRouter from "./bundles";

const router: IRouter = Router();

router.use(healthRouter);
router.use(trucksRouter);
router.use(bundlesRouter);

export default router;

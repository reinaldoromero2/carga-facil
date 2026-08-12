import { Router, type IRouter } from "express";
import healthRouter from "./health";
import trucksRouter from "./trucks";
import bundlesRouter from "./bundles";
import dataRouter from "./data";

const router: IRouter = Router();

router.use(healthRouter);
router.use(trucksRouter);
router.use(bundlesRouter);
router.use(dataRouter);

export default router;

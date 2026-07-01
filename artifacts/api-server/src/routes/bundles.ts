import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, bundlesTable } from "@workspace/db";
import {
  CreateBundleBody,
  UpdateBundleBody,
  GetBundleParams,
  GetBundleResponse,
  UpdateBundleParams,
  UpdateBundleResponse,
  DeleteBundleParams,
  ListBundlesResponse,
  CreateBundleResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/bundles", async (_req, res): Promise<void> => {
  const bundles = await db.select().from(bundlesTable).orderBy(bundlesTable.createdAt);
  res.json(ListBundlesResponse.parse(bundles));
});

router.post("/bundles", async (req, res): Promise<void> => {
  const parsed = CreateBundleBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [bundle] = await db.insert(bundlesTable).values(parsed.data).returning();

  res.status(201).json(CreateBundleResponse.parse(bundle));
});

router.get("/bundles/:id", async (req, res): Promise<void> => {
  const params = GetBundleParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [bundle] = await db
    .select()
    .from(bundlesTable)
    .where(eq(bundlesTable.id, params.data.id));

  if (!bundle) {
    res.status(404).json({ error: "Bundle not found" });
    return;
  }

  res.json(GetBundleResponse.parse(bundle));
});

router.patch("/bundles/:id", async (req, res): Promise<void> => {
  const params = UpdateBundleParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdateBundleBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [bundle] = await db
    .update(bundlesTable)
    .set(parsed.data)
    .where(eq(bundlesTable.id, params.data.id))
    .returning();

  if (!bundle) {
    res.status(404).json({ error: "Bundle not found" });
    return;
  }

  res.json(UpdateBundleResponse.parse(bundle));
});

router.delete("/bundles/:id", async (req, res): Promise<void> => {
  const params = DeleteBundleParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [bundle] = await db
    .delete(bundlesTable)
    .where(eq(bundlesTable.id, params.data.id))
    .returning();

  if (!bundle) {
    res.status(404).json({ error: "Bundle not found" });
    return;
  }

  res.sendStatus(204);
});

export default router;

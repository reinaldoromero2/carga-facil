import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, trucksTable } from "@workspace/db";
import {
  CreateTruckBody,
  UpdateTruckBody,
  GetTruckParams,
  GetTruckResponse,
  UpdateTruckParams,
  UpdateTruckResponse,
  DeleteTruckParams,
  ListTrucksResponse,
  CreateTruckResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/trucks", async (_req, res): Promise<void> => {
  const trucks = await db.select().from(trucksTable).orderBy(trucksTable.createdAt);
  res.json(ListTrucksResponse.parse(trucks));
});

router.post("/trucks", async (req, res): Promise<void> => {
  const parsed = CreateTruckBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [truck] = await db.insert(trucksTable).values(parsed.data).returning();

  res.status(201).json(CreateTruckResponse.parse(truck));
});

router.get("/trucks/:id", async (req, res): Promise<void> => {
  const params = GetTruckParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [truck] = await db
    .select()
    .from(trucksTable)
    .where(eq(trucksTable.id, params.data.id));

  if (!truck) {
    res.status(404).json({ error: "Truck not found" });
    return;
  }

  res.json(GetTruckResponse.parse(truck));
});

router.patch("/trucks/:id", async (req, res): Promise<void> => {
  const params = UpdateTruckParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdateTruckBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [truck] = await db
    .update(trucksTable)
    .set(parsed.data)
    .where(eq(trucksTable.id, params.data.id))
    .returning();

  if (!truck) {
    res.status(404).json({ error: "Truck not found" });
    return;
  }

  res.json(UpdateTruckResponse.parse(truck));
});

router.delete("/trucks/:id", async (req, res): Promise<void> => {
  const params = DeleteTruckParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [truck] = await db
    .delete(trucksTable)
    .where(eq(trucksTable.id, params.data.id))
    .returning();

  if (!truck) {
    res.status(404).json({ error: "Truck not found" });
    return;
  }

  res.sendStatus(204);
});

export default router;

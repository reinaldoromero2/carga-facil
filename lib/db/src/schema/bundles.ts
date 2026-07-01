import { pgTable, serial, text, numeric, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const bundlesTable = pgTable("bundles", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  lengthMeters: numeric("length_meters", { mode: "number" }).notNull(),
  widthMeters: numeric("width_meters", { mode: "number" }).notNull(),
  piecesPerBundle: integer("pieces_per_bundle").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertBundleSchema = createInsertSchema(bundlesTable).omit({
  id: true,
  createdAt: true,
});
export type InsertBundle = z.infer<typeof insertBundleSchema>;
export type Bundle = typeof bundlesTable.$inferSelect;

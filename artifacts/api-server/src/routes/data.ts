import { Router, type IRouter } from "express";
import multer from "multer";
import * as XLSX from "xlsx";
import { sql } from "drizzle-orm";
import { db, trucksTable, bundlesTable } from "@workspace/db";

const router: IRouter = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

// ─── Export ────────────────────────────────────────────────────────────────────
router.get("/data/export", async (_req, res): Promise<void> => {
  const trucks = await db.select().from(trucksTable).orderBy(trucksTable.id);
  const bundles = await db.select().from(bundlesTable).orderBy(bundlesTable.id);

  const wb = XLSX.utils.book_new();

  const trucksWS = XLSX.utils.json_to_sheet(
    trucks.map(t => ({
      ID: t.id,
      Nome: t.name,
      "Comprimento (m)": t.lengthMeters,
      "Largura (m)": t.widthMeters,
    }))
  );
  const bundlesWS = XLSX.utils.json_to_sheet(
    bundles.map(b => ({
      ID: b.id,
      Nome: b.name,
      "Comprimento (m)": b.lengthMeters,
      "Largura (m)": b.widthMeters,
      "Peças por Fardo": b.piecesPerBundle,
    }))
  );

  XLSX.utils.book_append_sheet(wb, trucksWS, "Caminhões");
  XLSX.utils.book_append_sheet(wb, bundlesWS, "Fardos");

  const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  const date = new Date().toISOString().slice(0, 10);

  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="carga-facil-${date}.xlsx"`);
  res.send(buffer);
});

// ─── Import ────────────────────────────────────────────────────────────────────
router.post("/data/import", upload.single("file"), async (req, res): Promise<void> => {
  if (!req.file) {
    res.status(400).json({ error: "Nenhum arquivo enviado." });
    return;
  }

  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.read(req.file.buffer, { type: "buffer" });
  } catch {
    res.status(400).json({ error: "Arquivo inválido ou corrompido." });
    return;
  }

  const trucksSheet = wb.Sheets["Caminhões"];
  const bundlesSheet = wb.Sheets["Fardos"];

  if (!trucksSheet || !bundlesSheet) {
    res.status(400).json({ error: "Arquivo inválido. As abas 'Caminhões' e 'Fardos' são obrigatórias." });
    return;
  }

  const trucksRaw = XLSX.utils.sheet_to_json(trucksSheet) as Record<string, unknown>[];
  const bundlesRaw = XLSX.utils.sheet_to_json(bundlesSheet) as Record<string, unknown>[];

  const trucksToUpsert = trucksRaw
    .filter(r => r["Nome"] && r["Comprimento (m)"] != null && r["Largura (m)"] != null)
    .map(r => ({
      id: r["ID"] != null ? Number(r["ID"]) : undefined,
      name: String(r["Nome"]),
      lengthMeters: Number(r["Comprimento (m)"]),
      widthMeters: Number(r["Largura (m)"]),
    }));

  const bundlesToUpsert = bundlesRaw
    .filter(r => r["Nome"] && r["Comprimento (m)"] != null && r["Largura (m)"] != null && r["Peças por Fardo"] != null)
    .map(r => ({
      id: r["ID"] != null ? Number(r["ID"]) : undefined,
      name: String(r["Nome"]),
      lengthMeters: Number(r["Comprimento (m)"]),
      widthMeters: Number(r["Largura (m)"]),
      piecesPerBundle: Number(r["Peças por Fardo"]),
    }));

  // Upsert trucks
  if (trucksToUpsert.length > 0) {
    const withIds = trucksToUpsert.filter(t => t.id != null) as Required<typeof trucksToUpsert[0]>[];
    const withoutIds = trucksToUpsert.filter(t => t.id == null).map(({ id: _id, ...rest }) => rest);

    if (withIds.length > 0) {
      await db.insert(trucksTable)
        .values(withIds)
        .onConflictDoUpdate({
          target: trucksTable.id,
          set: {
            name: sql`excluded.name`,
            lengthMeters: sql`excluded.length_meters`,
            widthMeters: sql`excluded.width_meters`,
          },
        });
    }
    if (withoutIds.length > 0) {
      await db.insert(trucksTable).values(withoutIds);
    }
  }

  // Upsert bundles
  if (bundlesToUpsert.length > 0) {
    const withIds = bundlesToUpsert.filter(b => b.id != null) as Required<typeof bundlesToUpsert[0]>[];
    const withoutIds = bundlesToUpsert.filter(b => b.id == null).map(({ id: _id, ...rest }) => rest);

    if (withIds.length > 0) {
      await db.insert(bundlesTable)
        .values(withIds)
        .onConflictDoUpdate({
          target: bundlesTable.id,
          set: {
            name: sql`excluded.name`,
            lengthMeters: sql`excluded.length_meters`,
            widthMeters: sql`excluded.width_meters`,
            piecesPerBundle: sql`excluded.pieces_per_bundle`,
          },
        });
    }
    if (withoutIds.length > 0) {
      await db.insert(bundlesTable).values(withoutIds);
    }
  }

  // Reset sequences so future auto-increments don't collide
  await db.execute(sql`SELECT setval(pg_get_serial_sequence('trucks', 'id'), COALESCE((SELECT MAX(id) FROM trucks), 0) + 1, false)`);
  await db.execute(sql`SELECT setval(pg_get_serial_sequence('bundles', 'id'), COALESCE((SELECT MAX(id) FROM bundles), 0) + 1, false)`);

  res.json({
    trucksImported: trucksToUpsert.length,
    bundlesImported: bundlesToUpsert.length,
  });
});

export default router;

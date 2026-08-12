import { Router, type IRouter } from "express";
import multer from "multer";
import ExcelJS from "exceljs";
import { sql } from "drizzle-orm";
import { db, trucksTable, bundlesTable } from "@workspace/db";

const router: IRouter = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

// ─── Export ────────────────────────────────────────────────────────────────────
router.get("/data/export", async (_req, res): Promise<void> => {
  const trucks = await db.select().from(trucksTable).orderBy(trucksTable.id);
  const bundles = await db.select().from(bundlesTable).orderBy(bundlesTable.id);

  const wb = new ExcelJS.Workbook();
  wb.creator = "Carga Fácil";
  wb.created = new Date();

  // ── Caminhões sheet ──
  const trucksSheet = wb.addWorksheet("Caminhões");
  trucksSheet.columns = [
    { header: "ID", key: "id", width: 8 },
    { header: "Nome", key: "name", width: 30 },
    { header: "Comprimento (m)", key: "lengthMeters", width: 18 },
    { header: "Largura (m)", key: "widthMeters", width: 14 },
  ];
  trucksSheet.getRow(1).font = { bold: true };
  trucks.forEach(t => trucksSheet.addRow({ id: t.id, name: t.name, lengthMeters: t.lengthMeters, widthMeters: t.widthMeters }));

  // ── Fardos sheet ──
  const bundlesSheet = wb.addWorksheet("Fardos");
  bundlesSheet.columns = [
    { header: "ID", key: "id", width: 8 },
    { header: "Nome", key: "name", width: 30 },
    { header: "Comprimento (m)", key: "lengthMeters", width: 18 },
    { header: "Largura (m)", key: "widthMeters", width: 14 },
    { header: "Peças por Fardo", key: "piecesPerBundle", width: 18 },
  ];
  bundlesSheet.getRow(1).font = { bold: true };
  bundles.forEach(b => bundlesSheet.addRow({ id: b.id, name: b.name, lengthMeters: b.lengthMeters, widthMeters: b.widthMeters, piecesPerBundle: b.piecesPerBundle }));

  const date = new Date().toISOString().slice(0, 10);
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="carga-facil-${date}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
});

// ─── Import ────────────────────────────────────────────────────────────────────
router.post("/data/import", upload.single("file"), async (req, res): Promise<void> => {
  if (!req.file) {
    res.status(400).json({ error: "Nenhum arquivo enviado." });
    return;
  }

  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(req.file.buffer);
  } catch {
    res.status(400).json({ error: "Arquivo inválido ou corrompido." });
    return;
  }

  const trucksSheet = wb.getWorksheet("Caminhões");
  const bundlesSheet = wb.getWorksheet("Fardos");

  if (!trucksSheet || !bundlesSheet) {
    res.status(400).json({ error: "Arquivo inválido. As abas 'Caminhões' e 'Fardos' são obrigatórias." });
    return;
  }

  // Helper to get cell value as primitive
  const cellVal = (cell: ExcelJS.Cell): unknown => {
    const v = cell.value;
    if (v === null || v === undefined) return null;
    if (typeof v === "object" && "result" in v) return (v as ExcelJS.CellFormulaValue).result;
    return v;
  };

  // Parse trucks (skip header row 1)
  const trucksToUpsert: { id?: number; name: string; lengthMeters: number; widthMeters: number }[] = [];
  trucksSheet.eachRow((row, rowNum) => {
    if (rowNum === 1) return;
    const name = String(cellVal(row.getCell(2)) ?? "").trim();
    const len = Number(cellVal(row.getCell(3)));
    const wid = Number(cellVal(row.getCell(4)));
    if (!name || isNaN(len) || isNaN(wid)) return;
    const rawId = cellVal(row.getCell(1));
    trucksToUpsert.push({ id: rawId != null ? Number(rawId) : undefined, name, lengthMeters: len, widthMeters: wid });
  });

  // Parse bundles (skip header row 1)
  const bundlesToUpsert: { id?: number; name: string; lengthMeters: number; widthMeters: number; piecesPerBundle: number }[] = [];
  bundlesSheet.eachRow((row, rowNum) => {
    if (rowNum === 1) return;
    const name = String(cellVal(row.getCell(2)) ?? "").trim();
    const len = Number(cellVal(row.getCell(3)));
    const wid = Number(cellVal(row.getCell(4)));
    const pcs = Number(cellVal(row.getCell(5)));
    if (!name || isNaN(len) || isNaN(wid) || isNaN(pcs)) return;
    const rawId = cellVal(row.getCell(1));
    bundlesToUpsert.push({ id: rawId != null ? Number(rawId) : undefined, name, lengthMeters: len, widthMeters: wid, piecesPerBundle: pcs });
  });

  // Upsert trucks
  if (trucksToUpsert.length > 0) {
    const withIds = trucksToUpsert.filter(t => t.id != null) as Required<(typeof trucksToUpsert)[0]>[];
    const withoutIds = trucksToUpsert.filter(t => t.id == null).map(({ id: _id, ...rest }) => rest);
    if (withIds.length > 0) {
      await db.insert(trucksTable).values(withIds).onConflictDoUpdate({
        target: trucksTable.id,
        set: { name: sql`excluded.name`, lengthMeters: sql`excluded.length_meters`, widthMeters: sql`excluded.width_meters` },
      });
    }
    if (withoutIds.length > 0) await db.insert(trucksTable).values(withoutIds);
  }

  // Upsert bundles
  if (bundlesToUpsert.length > 0) {
    const withIds = bundlesToUpsert.filter(b => b.id != null) as Required<(typeof bundlesToUpsert)[0]>[];
    const withoutIds = bundlesToUpsert.filter(b => b.id == null).map(({ id: _id, ...rest }) => rest);
    if (withIds.length > 0) {
      await db.insert(bundlesTable).values(withIds).onConflictDoUpdate({
        target: bundlesTable.id,
        set: {
          name: sql`excluded.name`,
          lengthMeters: sql`excluded.length_meters`,
          widthMeters: sql`excluded.width_meters`,
          piecesPerBundle: sql`excluded.pieces_per_bundle`,
        },
      });
    }
    if (withoutIds.length > 0) await db.insert(bundlesTable).values(withoutIds);
  }

  // Reset sequences so future inserts don't collide
  await db.execute(sql`SELECT setval(pg_get_serial_sequence('trucks', 'id'), COALESCE((SELECT MAX(id) FROM trucks), 0) + 1, false)`);
  await db.execute(sql`SELECT setval(pg_get_serial_sequence('bundles', 'id'), COALESCE((SELECT MAX(id) FROM bundles), 0) + 1, false)`);

  res.json({ trucksImported: trucksToUpsert.length, bundlesImported: bundlesToUpsert.length });
});

export default router;

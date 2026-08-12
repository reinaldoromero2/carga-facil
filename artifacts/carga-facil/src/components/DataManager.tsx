import { useRef, useState } from "react";
import { Database, Download, Upload, CheckCircle2, AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useQueryClient } from "@tanstack/react-query";
import { cn } from "@/lib/utils";

// Mirrors the setBaseUrl logic in main.tsx — prepends the API base when set.
const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, "") ?? "";

export function DataManager() {
  const [open, setOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [status, setStatus] = useState<
    | { kind: "idle" }
    | { kind: "success"; trucks: number; bundles: number }
    | { kind: "error"; message: string }
  >({ kind: "idle" });
  const fileRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  const handleExport = async () => {
    setExporting(true);
    try {
      const res = await fetch(`${API_BASE}/api/data/export`);
      if (!res.ok) throw new Error("Falha ao exportar.");
      const arrayBuffer = await res.arrayBuffer();
      const blob = new Blob([arrayBuffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `carga-facil-${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      setStatus({ kind: "error", message: "Não foi possível exportar o arquivo." });
    } finally {
      setExporting(false);
    }
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";

    setImporting(true);
    setStatus({ kind: "idle" });

    try {
      const form = new FormData();
      form.append("file", file);

      const res = await fetch(`${API_BASE}/api/data/import`, { method: "POST", body: form });
      const data = await res.json();

      if (!res.ok) {
        setStatus({ kind: "error", message: data.error ?? "Erro ao importar." });
        return;
      }

      setStatus({ kind: "success", trucks: data.trucksImported, bundles: data.bundlesImported });
      // Refresh cached queries so pages reflect the new data
      queryClient.invalidateQueries();
    } catch {
      setStatus({ kind: "error", message: "Não foi possível conectar ao servidor." });
    } finally {
      setImporting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) setStatus({ kind: "idle" }); }}>
      <DialogTrigger asChild>
        <button className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground transition-colors">
          <Database className="h-4 w-4 shrink-0" />
          Dados
        </button>
      </DialogTrigger>

      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Exportar / Importar Dados</DialogTitle>
        </DialogHeader>

        <div className="space-y-3 pt-2">
          {/* Export */}
          <div className="rounded-lg border p-4 space-y-2">
            <p className="text-sm font-medium">Exportar banco de dados</p>
            <p className="text-xs text-muted-foreground">
              Baixa um arquivo Excel (.xlsx) com todos os caminhões e fardos cadastrados.
            </p>
            <Button onClick={handleExport} disabled={exporting} variant="outline" className="w-full gap-2">
              {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              {exporting ? "Exportando…" : "Baixar Excel"}
            </Button>
          </div>

          {/* Import */}
          <div className="rounded-lg border p-4 space-y-2">
            <p className="text-sm font-medium">Importar banco de dados</p>
            <p className="text-xs text-muted-foreground">
              Selecione um arquivo exportado anteriormente. Registros existentes serão atualizados; novos serão criados.
            </p>
            <Button
              onClick={() => fileRef.current?.click()}
              disabled={importing}
              variant="outline"
              className="w-full gap-2"
            >
              {importing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              {importing ? "Importando…" : "Selecionar arquivo"}
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              onChange={handleImport}
            />
          </div>

          {/* Status feedback */}
          {status.kind === "success" && (
            <div className={cn("flex items-start gap-2 rounded-md p-3 text-sm bg-green-50 text-green-800 border border-green-200")}>
              <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
              <span>
                Importado com sucesso: <strong>{status.trucks}</strong> caminhão(ões) e{" "}
                <strong>{status.bundles}</strong> fardo(s).
              </span>
            </div>
          )}
          {status.kind === "error" && (
            <div className="flex items-start gap-2 rounded-md p-3 text-sm bg-red-50 text-red-800 border border-red-200">
              <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
              <span>{status.message}</span>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

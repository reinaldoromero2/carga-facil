import { useState, useRef } from "react";
import { 
  useListBundles, 
  useCreateBundle, 
  useUpdateBundle, 
  useDeleteBundle,
  getListBundlesQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { 
  Card, 
  CardContent, 
  CardHeader, 
  CardTitle 
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { 
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Plus, Pencil, Trash2, PackageOpen, Upload, FileSpreadsheet, CheckCircle2, XCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import * as XLSX from "xlsx";

export default function Bundles() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: bundles = [], isLoading } = useListBundles();
  
  const createBundle = useCreateBundle();
  const updateBundle = useUpdateBundle();
  const deleteBundle = useDeleteBundle();
  
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  // Excel import
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importResults, setImportResults] = useState<{
    ok: { name: string }[];
    errors: { row: number; name: string; reason: string }[];
  } | null>(null);
  
  const [formData, setFormData] = useState({
    name: "",
    lengthMeters: "",
    widthMeters: "",
    piecesPerBundle: "",
  });
  
  const openCreate = () => {
    setEditingId(null);
    setFormData({ name: "", lengthMeters: "", widthMeters: "", piecesPerBundle: "" });
    setIsFormOpen(true);
  };
  
  const openEdit = (bundle: any) => {
    setEditingId(bundle.id);
    setFormData({
      name: bundle.name,
      lengthMeters: bundle.lengthMeters.toString(),
      widthMeters: bundle.widthMeters.toString(),
      piecesPerBundle: bundle.piecesPerBundle.toString(),
    });
    setIsFormOpen(true);
  };
  
  const openDelete = (id: number) => {
    setEditingId(id);
    setIsDeleteOpen(true);
  };
  
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    const payload = {
      name: formData.name,
      lengthMeters: parseFloat(formData.lengthMeters),
      widthMeters: parseFloat(formData.widthMeters),
      piecesPerBundle: parseInt(formData.piecesPerBundle, 10),
    };
    
    if (editingId) {
      updateBundle.mutate(
        { id: editingId, data: payload },
        {
          onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: getListBundlesQueryKey() });
            setIsFormOpen(false);
            toast({ title: "Fardo atualizado com sucesso" });
          },
          onError: () => {
            toast({ title: "Erro ao atualizar fardo", variant: "destructive" });
          }
        }
      );
    } else {
      createBundle.mutate(
        { data: payload },
        {
          onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: getListBundlesQueryKey() });
            setIsFormOpen(false);
            toast({ title: "Fardo cadastrado com sucesso" });
          },
          onError: () => {
            toast({ title: "Erro ao cadastrar fardo", variant: "destructive" });
          }
        }
      );
    }
  };
  
  const handleDelete = () => {
    if (!editingId) return;
    
    deleteBundle.mutate(
      { id: editingId },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListBundlesQueryKey() });
          setIsDeleteOpen(false);
          toast({ title: "Fardo removido com sucesso" });
        },
        onError: () => {
          toast({ title: "Erro ao remover fardo", variant: "destructive" });
        }
      }
    );
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    // Reset input so same file can be re-selected
    e.target.value = "";

    setIsImporting(true);
    const ok: { name: string }[] = [];
    const errors: { row: number; name: string; reason: string }[] = [];

    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: "array" });
      const ws = wb.Sheets[wb.SheetNames[0]];
      // Convert to array of arrays (raw rows, header row included)
      const rows: unknown[][] = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });

      // Find header row index (first row that contains at least 2 non-empty cells)
      const dataRows = rows.filter((r) => r.some((c) => String(c).trim() !== ""));
      // Skip the first row as header
      const bodyRows = dataRows.slice(1);

      await Promise.all(
        bodyRows.map(async (row, idx) => {
          const rowNum = idx + 2; // 1-based + skip header
          const name = String(row[0] ?? "").trim();
          const rawLen = String(row[1] ?? "").replace(",", ".");
          const rawWid = String(row[2] ?? "").replace(",", ".");
          const rawPcs = String(row[3] ?? "").replace(",", ".");

          if (!name) {
            errors.push({ row: rowNum, name: `Linha ${rowNum}`, reason: "Nome vazio" });
            return;
          }
          const lengthMeters = parseFloat(rawLen);
          const widthMeters = parseFloat(rawWid);
          const piecesPerBundle = parseInt(rawPcs, 10);

          if (isNaN(lengthMeters) || lengthMeters <= 0) {
            errors.push({ row: rowNum, name, reason: "Comprimento inválido" });
            return;
          }
          if (isNaN(widthMeters) || widthMeters <= 0) {
            errors.push({ row: rowNum, name, reason: "Largura inválida" });
            return;
          }
          if (isNaN(piecesPerBundle) || piecesPerBundle < 1) {
            errors.push({ row: rowNum, name, reason: "Quantidade por fardo inválida" });
            return;
          }

          try {
            await new Promise<void>((resolve, reject) => {
              createBundle.mutate(
                { data: { name, lengthMeters, widthMeters, piecesPerBundle } },
                { onSuccess: () => resolve(), onError: () => reject() }
              );
            });
            ok.push({ name });
          } catch {
            errors.push({ row: rowNum, name, reason: "Erro ao salvar no banco" });
          }
        })
      );
    } catch {
      toast({ title: "Erro ao ler o arquivo Excel", variant: "destructive" });
      setIsImporting(false);
      return;
    }

    queryClient.invalidateQueries({ queryKey: getListBundlesQueryKey() });
    setIsImporting(false);
    setImportResults({ ok, errors });
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Hidden file input for Excel import */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.ods,.csv"
        className="hidden"
        onChange={handleImportFile}
      />

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold tracking-tight">Tipos de Fardos</h1>
          <p className="text-muted-foreground mt-1">Gerencie as dimensões padrão dos fardos e peças por fardo.</p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => fileInputRef.current?.click()}
            disabled={isImporting}
          >
            {isImporting ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-current mr-2" />
                Importando...
              </>
            ) : (
              <>
                <FileSpreadsheet className="mr-2 h-4 w-4" /> Importar Excel
              </>
            )}
          </Button>
          <Button onClick={openCreate} className="bg-emerald-600 hover:bg-emerald-700 text-white">
            <Plus className="mr-2 h-4 w-4" /> Novo Fardo
          </Button>
        </div>
      </div>
      
      {isLoading ? (
        <div className="flex items-center justify-center h-40">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </div>
      ) : bundles.length === 0 ? (
        <div className="border-2 border-dashed rounded-lg p-12 text-center flex flex-col items-center">
          <PackageOpen className="h-12 w-12 text-muted-foreground mb-4 opacity-20" />
          <h3 className="text-lg font-medium">Nenhum fardo cadastrado</h3>
          <p className="text-sm text-muted-foreground mt-1 mb-4">Adicione seu primeiro tipo de fardo para começar.</p>
          <Button onClick={openCreate} variant="outline">Cadastrar Fardo</Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {bundles.map(bundle => (
            <Card key={bundle.id} className="overflow-hidden border-t-4 border-t-emerald-500">
              <CardHeader className="pb-2">
                <CardTitle className="text-xl">{bundle.name}</CardTitle>
                <div className="text-xs text-muted-foreground">
                  Cadastrado em {format(new Date(bundle.createdAt), "dd/MM/yyyy")}
                </div>
              </CardHeader>
              <CardContent>
                <div className="bg-slate-50 dark:bg-slate-900 rounded-md p-3 mb-4 flex items-center justify-center border">
                  <div className="text-center">
                    <span className="text-2xl font-bold font-display text-emerald-600 dark:text-emerald-400">{bundle.piecesPerBundle}</span>
                    <span className="text-xs block text-muted-foreground font-medium uppercase tracking-wider mt-0.5">Peças / Fardo</span>
                  </div>
                </div>
              
                <div className="flex items-center justify-between text-sm py-2 border-b">
                  <span className="text-muted-foreground">Comprimento</span>
                  <span className="font-semibold">{bundle.lengthMeters.toFixed(2)}m</span>
                </div>
                <div className="flex items-center justify-between text-sm py-2 border-b">
                  <span className="text-muted-foreground">Largura</span>
                  <span className="font-semibold">{bundle.widthMeters.toFixed(2)}m</span>
                </div>
                
                <div className="flex gap-2 mt-4">
                  <Button variant="outline" size="sm" className="flex-1" onClick={() => openEdit(bundle)}>
                    <Pencil className="h-4 w-4 mr-2" /> Editar
                  </Button>
                  <Button variant="outline" size="sm" className="text-destructive hover:bg-destructive hover:text-white" onClick={() => openDelete(bundle.id)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      
      {/* Form Dialog */}
      <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingId ? "Editar Fardo" : "Novo Fardo"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Nome do Fardo</Label>
              <Input 
                id="name" 
                value={formData.name} 
                onChange={(e) => setFormData({...formData, name: e.target.value})} 
                placeholder="Ex: Fardo Tubo 3/4" 
                required 
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pieces">Peças por Fardo</Label>
              <Input 
                id="pieces" 
                type="number" 
                min="1" 
                value={formData.piecesPerBundle} 
                onChange={(e) => setFormData({...formData, piecesPerBundle: e.target.value})} 
                placeholder="Ex: 50" 
                required 
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="length">Comprimento (m)</Label>
                <Input 
                  id="length" 
                  type="number" 
                  step="0.01" 
                  min="0.1" 
                  value={formData.lengthMeters} 
                  onChange={(e) => setFormData({...formData, lengthMeters: e.target.value})} 
                  placeholder="Ex: 1.2" 
                  required 
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="width">Largura (m)</Label>
                <Input 
                  id="width" 
                  type="number" 
                  step="0.01" 
                  min="0.1" 
                  value={formData.widthMeters} 
                  onChange={(e) => setFormData({...formData, widthMeters: e.target.value})} 
                  placeholder="Ex: 0.8" 
                  required 
                />
              </div>
            </div>
            <DialogFooter className="pt-4">
              <Button type="button" variant="outline" onClick={() => setIsFormOpen(false)}>Cancelar</Button>
              <Button type="submit" className="bg-emerald-600 hover:bg-emerald-700 text-white" disabled={createBundle.isPending || updateBundle.isPending}>
                {createBundle.isPending || updateBundle.isPending ? "Salvando..." : "Salvar"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      
      {/* Delete Confirmation */}
      <AlertDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir fardo?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita. O tipo de fardo será removido permanentemente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {deleteBundle.isPending ? "Excluindo..." : "Excluir"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Import Results Dialog */}
      <Dialog open={!!importResults} onOpenChange={() => setImportResults(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Upload className="h-5 w-5" /> Resultado da Importação
            </DialogTitle>
            <DialogDescription>
              {importResults && (
                <>
                  {importResults.ok.length} fardo{importResults.ok.length !== 1 ? "s" : ""} importado{importResults.ok.length !== 1 ? "s" : ""}
                  {importResults.errors.length > 0 && `, ${importResults.errors.length} com erro`}.
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          {importResults && (
            <div className="space-y-4 max-h-80 overflow-y-auto pr-1">
              {importResults.ok.length > 0 && (
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">Importados com sucesso</p>
                  {importResults.ok.map((item, i) => (
                    <div key={i} className="flex items-center gap-2 text-sm py-1 border-b last:border-0">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      <span>{item.name}</span>
                    </div>
                  ))}
                </div>
              )}
              {importResults.errors.length > 0 && (
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-destructive uppercase tracking-wider">Erros</p>
                  {importResults.errors.map((err, i) => (
                    <div key={i} className="flex items-start gap-2 text-sm py-1 border-b last:border-0">
                      <XCircle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
                      <div>
                        <span className="font-medium">{err.name}</span>
                        <span className="text-muted-foreground ml-2">— {err.reason}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <DialogFooter className="pt-2">
            <Button onClick={() => setImportResults(null)}>Fechar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

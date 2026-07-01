import { useState } from "react";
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
import { Plus, Pencil, Trash2, PackageOpen } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";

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

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold tracking-tight">Tipos de Fardos</h1>
          <p className="text-muted-foreground mt-1">Gerencie as dimensões padrão dos fardos e peças por fardo.</p>
        </div>
        <Button onClick={openCreate} className="bg-emerald-600 hover:bg-emerald-700 text-white">
          <Plus className="mr-2 h-4 w-4" /> Novo Fardo
        </Button>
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
    </div>
  );
}

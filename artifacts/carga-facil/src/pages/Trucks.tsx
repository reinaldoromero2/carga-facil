import { useState, useRef } from "react";
import { 
  useListTrucks, 
  useCreateTruck, 
  useUpdateTruck, 
  useDeleteTruck,
  getListTrucksQueryKey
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
import { Plus, Pencil, Trash2, Truck as TruckIcon } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";

export default function Trucks() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: trucks = [], isLoading } = useListTrucks();
  
  const createTruck = useCreateTruck();
  const updateTruck = useUpdateTruck();
  const deleteTruck = useDeleteTruck();
  
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  
  const [formData, setFormData] = useState({
    name: "",
    lengthMeters: "",
    widthMeters: "",
  });
  
  const openCreate = () => {
    setEditingId(null);
    setFormData({ name: "", lengthMeters: "", widthMeters: "" });
    setIsFormOpen(true);
  };
  
  const openEdit = (truck: any) => {
    setEditingId(truck.id);
    setFormData({
      name: truck.name,
      lengthMeters: truck.lengthMeters.toString(),
      widthMeters: truck.widthMeters.toString(),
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
    };
    
    if (editingId) {
      updateTruck.mutate(
        { id: editingId, data: payload },
        {
          onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: getListTrucksQueryKey() });
            setIsFormOpen(false);
            toast({ title: "Caminhão atualizado com sucesso" });
          },
          onError: () => {
            toast({ title: "Erro ao atualizar caminhão", variant: "destructive" });
          }
        }
      );
    } else {
      createTruck.mutate(
        { data: payload },
        {
          onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: getListTrucksQueryKey() });
            setIsFormOpen(false);
            toast({ title: "Caminhão cadastrado com sucesso" });
          },
          onError: () => {
            toast({ title: "Erro ao cadastrar caminhão", variant: "destructive" });
          }
        }
      );
    }
  };
  
  const handleDelete = () => {
    if (!editingId) return;
    
    deleteTruck.mutate(
      { id: editingId },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListTrucksQueryKey() });
          setIsDeleteOpen(false);
          toast({ title: "Caminhão removido com sucesso" });
        },
        onError: () => {
          toast({ title: "Erro ao remover caminhão", variant: "destructive" });
        }
      }
    );
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold tracking-tight">Caminhões</h1>
          <p className="text-muted-foreground mt-1">Gerencie a frota de veículos disponíveis.</p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" /> Novo Caminhão
        </Button>
      </div>
      
      {isLoading ? (
        <div className="flex items-center justify-center h-40">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </div>
      ) : trucks.length === 0 ? (
        <div className="border-2 border-dashed rounded-lg p-12 text-center flex flex-col items-center">
          <TruckIcon className="h-12 w-12 text-muted-foreground mb-4 opacity-20" />
          <h3 className="text-lg font-medium">Nenhum caminhão cadastrado</h3>
          <p className="text-sm text-muted-foreground mt-1 mb-4">Adicione seu primeiro veículo para começar.</p>
          <Button onClick={openCreate} variant="outline">Cadastrar Caminhão</Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {trucks.map(truck => (
            <Card key={truck.id} className="overflow-hidden">
              <div className="h-2 bg-primary"></div>
              <CardHeader className="pb-2">
                <CardTitle className="text-xl">{truck.name}</CardTitle>
                <div className="text-xs text-muted-foreground">
                  Cadastrado em {format(new Date(truck.createdAt), "dd/MM/yyyy")}
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between text-sm py-2 border-b">
                  <span className="text-muted-foreground">Comprimento</span>
                  <span className="font-semibold">{truck.lengthMeters.toFixed(2)}m</span>
                </div>
                <div className="flex items-center justify-between text-sm py-2 border-b">
                  <span className="text-muted-foreground">Largura</span>
                  <span className="font-semibold">{truck.widthMeters.toFixed(2)}m</span>
                </div>
                <div className="flex items-center justify-between text-sm py-2">
                  <span className="text-muted-foreground">Área Total</span>
                  <span className="font-semibold">{(truck.lengthMeters * truck.widthMeters).toFixed(2)}m²</span>
                </div>
                
                <div className="flex gap-2 mt-4">
                  <Button variant="outline" size="sm" className="flex-1" onClick={() => openEdit(truck)}>
                    <Pencil className="h-4 w-4 mr-2" /> Editar
                  </Button>
                  <Button variant="outline" size="sm" className="text-destructive hover:bg-destructive hover:text-white" onClick={() => openDelete(truck.id)}>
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
            <DialogTitle>{editingId ? "Editar Caminhão" : "Novo Caminhão"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Nome / Placa</Label>
              <Input 
                id="name" 
                value={formData.name} 
                onChange={(e) => setFormData({...formData, name: e.target.value})} 
                placeholder="Ex: Truck 1519" 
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
                  placeholder="Ex: 8.5" 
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
                  placeholder="Ex: 2.4" 
                  required 
                />
              </div>
            </div>
            <DialogFooter className="pt-4">
              <Button type="button" variant="outline" onClick={() => setIsFormOpen(false)}>Cancelar</Button>
              <Button type="submit" disabled={createTruck.isPending || updateTruck.isPending}>
                {createTruck.isPending || updateTruck.isPending ? "Salvando..." : "Salvar"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      
      {/* Delete Confirmation */}
      <AlertDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir caminhão?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita. O caminhão será removido permanentemente do sistema.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {deleteTruck.isPending ? "Excluindo..." : "Excluir"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

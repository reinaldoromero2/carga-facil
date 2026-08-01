import React, { useState, useMemo, useRef, useCallback } from "react";
import { useCalculatorState, LineItem } from "@/hooks/useCalculatorState";
import { 
  useListTrucks, 
  useListBundles 
} from "@workspace/api-client-react";
import { 
  Card, 
  CardContent, 
  CardDescription, 
  CardHeader, 
  CardTitle 
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from "@/components/ui/select";
import { Plus, Trash2, AlertTriangle, CheckCircle2, Layers, Maximize2, Printer, RotateCcw, Copy } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { packItems, ItemToPack, PartialStack, combinePartialStacks, maxAdditionalFit } from "@/lib/packing";
import { cn } from "@/lib/utils";
import type { Bundle } from "@workspace/api-client-react";
import { Combobox } from "@/components/ui/combobox";


const COLORS = [
  "#2563eb", // blue-600
  "#059669", // blue-600
  "#d97706", // amber-600
  "#7c3aed", // violet-600
  "#db2777", // pink-600
  "#ea580c", // orange-600
];

/**
 * Scans the truck for the first position where a rect of (w × h) fits
 * without overlapping any of the occupied rectangles.
 * Returns {x, y} in metres, or null if the truck is full.
 */
function findFreeSpot(
  w: number, h: number,
  truckW: number, truckH: number,
  occupied: Array<{ x: number; y: number; width: number; length: number }>,
  step = 0.05
): { x: number; y: number } | null {
  for (let y = 0; y + h <= truckH + 0.001; y = Math.round((y + step) * 1000) / 1000) {
    for (let x = 0; x + w <= truckW + 0.001; x = Math.round((x + step) * 1000) / 1000) {
      const cx = Math.min(x, truckW - w);
      const cy = Math.min(y, truckH - h);
      if (!occupied.some(o => rectsOverlap(cx, cy, w, h, o.x, o.y, o.width, o.length))) {
        return { x: Math.round(cx * 100) / 100, y: Math.round(cy * 100) / 100 };
      }
    }
  }
  return null;
}

/** Returns true if rectangle A and B overlap (with optional small gap to avoid touching edges). */
function rectsOverlap(
  ax: number, ay: number, aw: number, ah: number,
  bx: number, by: number, bw: number, bh: number,
  gap = 0.001
): boolean {
  return ax + gap < bx + bw && ax + aw - gap > bx && ay + gap < by + bh && ay + ah - gap > by;
}

function buildItemsToPack(
  lines: LineItem[],
  bundles: Bundle[],
  maxStackHeight: number,
  rotations: Record<string, boolean> = {}
): ItemToPack[] {
  const items: ItemToPack[] = [];
  const partials: PartialStack[] = [];

  lines.forEach((line, index) => {
    if (!line.bundleId || !line.pieces || line.pieces <= 0) return;

    const bundle = bundles.find(b => b.id === line.bundleId);
    if (!bundle) return;

    const exactBundles = line.pieces / bundle.piecesPerBundle;
    const wholeBundles = Math.floor(exactBundles);
    const fraction = exactBundles - wholeBundles;
    const color = COLORS[index % COLORS.length];

    for (let i = 0; i < wholeBundles; i++) {
      const itemId = `${line.id}-${i}`;
      const isRotated = rotations[itemId] ?? false;
      items.push({
        id: itemId,
        lineItemId: line.id,
        name: bundle.name,
        width: isRotated ? bundle.lengthMeters : bundle.widthMeters,
        length: isRotated ? bundle.widthMeters : bundle.lengthMeters,
        colorHex: color,
        pieces: bundle.piecesPerBundle,
      });
    }

    // Leftover fraction (e.g. half a fardo) goes into a shared pool so it
    // can be stacked in the same footprint as another line's leftover.
    if (fraction > 1e-9) {
      const partialId = `${line.id}-partial`;
      const isRotated = rotations[partialId] ?? false;
      partials.push({
        id: partialId,
        lineItemId: line.id,
        name: bundle.name,
        width: isRotated ? bundle.lengthMeters : bundle.widthMeters,
        length: isRotated ? bundle.widthMeters : bundle.lengthMeters,
        colorHex: color,
        fraction,
        pieces: Math.round(fraction * bundle.piecesPerBundle),
      });
    }
  });

  return [...items, ...combinePartialStacks(partials, maxStackHeight)];
}

export default function Calculator() {
  const { data: trucks = [], isLoading: isLoadingTrucks } = useListTrucks();
  const { data: bundles = [], isLoading: isLoadingBundles } = useListBundles();
  
  const {
    selectedTruckId, setSelectedTruckId,
    lineItems, setLineItems,
    maxStackHeight, setMaxStackHeight,
    rotations, setRotations,
    positionOverrides, setPositionOverrides,
    clearState,
  } = useCalculatorState();
  const [openPopoverId, setOpenPopoverId] = useState<string | null>(null);
  const [dragging, setDragging] = useState<{
    itemId: string;
    startMouseX: number;
    startMouseY: number;
    startItemX: number;
    startItemY: number;
    hasMoved: boolean;
    liveX: number;
    liveY: number;
  } | null>(null);
  const truckBedRef = useRef<HTMLDivElement>(null);
  const justDraggedRef = useRef(false);
  
  const selectedTruck = useMemo(() => 
    trucks.find(t => t.id.toString() === selectedTruckId),
  [trucks, selectedTruckId]);
  
  const addLineItem = () => {
    setLineItems([...lineItems, { id: crypto.randomUUID(), bundleId: null, pieces: 0 }]);
  };
  
  const removeLineItem = (id: string) => {
    if (lineItems.length > 1) {
      setLineItems(lineItems.filter(item => item.id !== id));
    }
  };
  
  const updateLineItem = (id: string, field: keyof LineItem, value: any) => {
    setLineItems(lineItems.map(item => 
      item.id === id ? { ...item, [field]: value } : item
    ));
  };
  
  const itemsToPack = useMemo(() => 
    buildItemsToPack(lineItems, bundles, parseInt(maxStackHeight, 10), rotations),
  [lineItems, bundles, maxStackHeight, rotations]);
  
  const fillMaxForLine = (lineId: string) => {
    const line = lineItems.find(l => l.id === lineId);
    if (!line || !line.bundleId || !selectedTruck) return;
    
    const bundle = bundles.find(b => b.id === line.bundleId);
    if (!bundle) return;
    
    const otherLines = lineItems.filter(l => l.id !== lineId);
    const otherItems = buildItemsToPack(otherLines, bundles, parseInt(maxStackHeight, 10));
    
    const maxBundles = maxAdditionalFit(
      selectedTruck.widthMeters,
      selectedTruck.lengthMeters,
      otherItems,
      bundle.widthMeters,
      bundle.lengthMeters
    );
    
    updateLineItem(lineId, "pieces", maxBundles * bundle.piecesPerBundle);
  };
  
  const packingResult = useMemo(() => {
    if (!selectedTruck) return null;
    return packItems(selectedTruck.widthMeters, selectedTruck.lengthMeters, itemsToPack);
  }, [selectedTruck, itemsToPack]);

  // Apply manual position overrides on top of auto-pack result
  const packingResultWithOverrides = useMemo(() => {
    if (!packingResult || !selectedTruck) return null;
    const packed = packingResult.packed.map(item => {
      const pos = positionOverrides[item.id];
      return pos ? { ...item, x: pos.x, y: pos.y } : item;
    });
    const totalLength = packed.reduce((max, p) => Math.max(max, p.y + p.length), 0);
    const maxWidth = packed.reduce((max, p) => Math.max(max, p.x + p.width), 0);
    const overflow = totalLength > selectedTruck.lengthMeters || maxWidth > selectedTruck.widthMeters;
    return { ...packingResult, packed, totalLength, maxWidth, overflow };
  }, [packingResult, positionOverrides, selectedTruck]);
  
  const lineSummaries = useMemo(() => {
    return lineItems
      .map((line, index) => {
        if (!line.bundleId || !line.pieces || line.pieces <= 0) return null;
        const bundle = bundles.find(b => b.id === line.bundleId);
        if (!bundle) return null;

        const exactBundles = line.pieces / bundle.piecesPerBundle;
        const bundlesNeeded = Math.ceil(exactBundles);
        const colorHex = COLORS[index % COLORS.length];

        // Actual truck-length occupied = unique rows (y-positions) this item
        // appears in × its bundle length. Side-by-side bundles share the same
        // row, so we must not double-count them.
        let metersUsed: number;
        if (packingResultWithOverrides) {
          const myItems = packingResultWithOverrides.packed.filter(p => p.colorHex === colorHex);
          const uniqueRows = new Set(myItems.map(p => p.y));
          metersUsed = uniqueRows.size * bundle.lengthMeters;
        } else {
          // Fallback before a truck is selected
          const perRow = Math.max(1, Math.floor(1 / bundle.widthMeters)); // rough estimate
          metersUsed = Math.ceil(bundlesNeeded / perRow) * bundle.lengthMeters;
        }

        return {
          id: line.id,
          name: bundle.name,
          colorHex,
          bundlesNeeded,
          metersUsed,
        };
      })
      .filter((summary): summary is NonNullable<typeof summary> => summary !== null);
  }, [lineItems, bundles, packingResultWithOverrides]);

  const spaceRemainingMeters = useMemo(() => {
    if (!selectedTruck || !packingResultWithOverrides) return null;
    return selectedTruck.lengthMeters - packingResultWithOverrides.totalLength;
  }, [selectedTruck, packingResultWithOverrides]);

  const scale = useMemo(() => {
    if (!selectedTruck) return 1;
    // We want the truck drawing to fit within a certain container size
    // max width container is maybe 600px
    const maxContainerWidth = 600;
    const maxContainerHeight = 600;
    
    const scaleX = maxContainerWidth / selectedTruck.widthMeters;
    const scaleY = maxContainerHeight / selectedTruck.lengthMeters;
    
    return Math.min(scaleX, scaleY, 100); // Max scale 100px per meter
  }, [selectedTruck]);


  // --- Drag handlers ---
  const handleItemMouseDown = useCallback((e: React.MouseEvent, item: { id: string; x: number; y: number }) => {
    if (e.button !== 0) return; // only left click
    e.preventDefault(); // prevent text selection during drag
    justDraggedRef.current = false;
    const pos = positionOverrides[item.id] ?? { x: item.x, y: item.y };
    setDragging({
      itemId: item.id,
      startMouseX: e.clientX,
      startMouseY: e.clientY,
      startItemX: pos.x,
      startItemY: pos.y,
      hasMoved: false,
      liveX: pos.x,
      liveY: pos.y,
    });
  }, [positionOverrides]);

  const handleTruckMouseMove = useCallback((e: React.MouseEvent) => {
    if (!dragging || !selectedTruck || !packingResultWithOverrides) return;
    const dx = e.clientX - dragging.startMouseX;
    const dy = e.clientY - dragging.startMouseY;
    const item = packingResultWithOverrides.packed.find(p => p.id === dragging.itemId);
    if (!item) return;

    // Candidate position clamped to truck bounds
    const rawX = Math.max(0, Math.min(selectedTruck.widthMeters - item.width, dragging.startItemX + dx / scale));
    const rawY = Math.max(0, Math.min(selectedTruck.lengthMeters - item.length, dragging.startItemY + dy / scale));

    // Other items' current positions (excluding the one being dragged)
    const others = packingResultWithOverrides.packed.filter(p => p.id !== dragging.itemId);

    const collides = (tx: number, ty: number) =>
      others.some(o => rectsOverlap(tx, ty, item.width, item.length, o.x, o.y, o.width, o.length));

    // Try full move → slide along X → slide along Y → stay
    let finalX = dragging.liveX;
    let finalY = dragging.liveY;
    if (!collides(rawX, rawY)) {
      finalX = rawX; finalY = rawY;
    } else if (!collides(rawX, dragging.liveY)) {
      finalX = rawX;
    } else if (!collides(dragging.liveX, rawY)) {
      finalY = rawY;
    }

    const hasMoved = dragging.hasMoved || Math.abs(dx) > 5 || Math.abs(dy) > 5;
    setDragging(prev => prev ? { ...prev, hasMoved, liveX: finalX, liveY: finalY } : null);
  }, [dragging, selectedTruck, packingResultWithOverrides, scale]);

  const handleTruckMouseUp = useCallback(() => {
    if (!dragging) return;
    if (dragging.hasMoved) {
      justDraggedRef.current = true;
      setPositionOverrides(prev => ({ ...prev, [dragging.itemId]: { x: dragging.liveX, y: dragging.liveY } }));
      setOpenPopoverId(null);
      // Clear flag after click event has had a chance to fire
      setTimeout(() => { justDraggedRef.current = false; }, 100);
    }
    setDragging(null);
  }, [dragging]);

  const resetItemPosition = useCallback((itemId: string) => {
    setPositionOverrides(prev => { const next = { ...prev }; delete next[itemId]; return next; });
  }, []);

  const resetAllPositions = useCallback(() => {
    setPositionOverrides({});
  }, []);

  const hasOverrides = Object.keys(positionOverrides).length > 0;

  // Computed data for the item action panel (rendered outside the truck bed)
  const openPackedItem = openPopoverId
    ? (packingResultWithOverrides?.packed.find(p => p.id === openPopoverId) ?? null)
    : null;
  const openLineItem = openPackedItem
    ? (lineItems.find(l => l.id === openPackedItem.lineItemId) ?? null)
    : null;
  const openBundle = openLineItem
    ? (bundles.find(b => b.id === openLineItem.bundleId) ?? null)
    : null;
  const openIsRotated = openPackedItem ? (rotations[openPackedItem.id] ?? false) : false;
  const openHasOverride = openPackedItem ? !!positionOverrides[openPackedItem.id] : false;

  // Find a free spot for a duplicate of the selected bundle (null = truck is full)
  const duplicateFreeSpot = useMemo(() => {
    if (!openBundle || !openPackedItem || !selectedTruck || !packingResultWithOverrides) return null;
    const w = openIsRotated ? openBundle.lengthMeters : openBundle.widthMeters;
    const h = openIsRotated ? openBundle.widthMeters : openBundle.lengthMeters;
    const occupied = packingResultWithOverrides.packed.map(p => ({
      x: p.x, y: p.y, width: p.width, length: p.length,
    }));
    return findFreeSpot(w, h, selectedTruck.widthMeters, selectedTruck.lengthMeters, occupied);
  }, [openBundle, openPackedItem, openIsRotated, selectedTruck, packingResultWithOverrides]);

  const stackedSlotsCount = useMemo(() => 
    itemsToPack.filter(item => (item.layers?.length ?? 0) > 1).length,
  [itemsToPack]);
  
  const partialFardosCount = useMemo(() => 
    itemsToPack.reduce((sum, item) => sum + (item.layers?.length ?? 0), 0),
  [itemsToPack]);
  
  if (isLoadingTrucks || isLoadingBundles) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <>
    <div className="max-w-6xl mx-auto space-y-6 print:hidden">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-display font-bold tracking-tight">Calculadora de Carga</h1>
          <p className="text-muted-foreground mt-1">Planeje o carregamento do seu caminhão de forma rápida.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            onClick={clearState}
            className="gap-2 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
          >
            <Trash2 className="h-4 w-4" />
            Limpar
          </Button>
          <Button
            variant="outline"
            onClick={() => window.print()}
            disabled={!selectedTruck}
            className="gap-2"
          >
            <Printer className="h-4 w-4" />
            Exportar / Imprimir PDF
          </Button>
        </div>
      </div>
      
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-6">
          <Card>
            <CardHeader className="pb-4">
              <CardTitle>1. Selecione o Caminhão</CardTitle>
            </CardHeader>
            <CardContent>
              <Combobox
                value={selectedTruckId}
                onValueChange={setSelectedTruckId}
                placeholder="Escolha um caminhão..."
                searchPlaceholder="Buscar caminhão..."
                emptyText="Nenhum caminhão encontrado."
                options={trucks.map(truck => ({
                  value: truck.id.toString(),
                  label: `${truck.name} (${truck.lengthMeters}m x ${truck.widthMeters}m)`,
                }))}
              />
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader className="pb-4 flex flex-row items-center justify-between">
              <div>
                <CardTitle>2. Adicione os Itens</CardTitle>
                <CardDescription>Quantidade de peças a serem enviadas.</CardDescription>
              </div>
              <Button size="sm" variant="outline" onClick={addLineItem} className="h-8">
                <Plus className="h-4 w-4 mr-1" /> Add
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {lineItems.map((item, index) => {
                const selectedBundle = bundles.find(b => b.id === item.bundleId);
                const bundlesNeeded = selectedBundle && item.pieces > 0 
                  ? Math.ceil(item.pieces / selectedBundle.piecesPerBundle) 
                  : 0;
                  
                return (
                  <div key={item.id} className="p-4 border rounded-lg bg-slate-50/50 dark:bg-slate-900/50 relative group transition-all">
                    {lineItems.length > 1 && (
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        className="absolute top-2 right-2 h-6 w-6 text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity"
                        onClick={() => removeLineItem(item.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                    
                    <div className="flex items-center gap-2 mb-3">
                      <div className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[index % COLORS.length] }}></div>
                      <span className="text-sm font-medium">Linha {index + 1}</span>
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Tipo de Fardo</Label>
                        <Combobox
                          value={item.bundleId?.toString() || ""}
                          onValueChange={(val) => updateLineItem(item.id, "bundleId", parseInt(val))}
                          placeholder="Selecione..."
                          searchPlaceholder="Buscar fardo..."
                          emptyText="Nenhum fardo encontrado."
                          options={bundles.map(bundle => ({
                            value: bundle.id.toString(),
                            label: `${bundle.name} (${bundle.piecesPerBundle} pçs/fardo)`,
                          }))}
                        />
                      </div>
                      
                      <div className="space-y-2">
                        <Label>Quantidade (Peças)</Label>
                        <div className="flex gap-2">
                          <Input 
                            type="number" 
                            min="0"
                            value={item.pieces || ""} 
                            onChange={(e) => updateLineItem(item.id, "pieces", parseInt(e.target.value) || 0)} 
                            placeholder="Ex: 500"
                          />
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="shrink-0"
                            disabled={!selectedTruck || !item.bundleId}
                            onClick={() => fillMaxForLine(item.id)}
                            title="Preencher com o máximo que cabe no espaço restante do caminhão"
                          >
                            <Maximize2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                    
                    {bundlesNeeded > 0 && (
                      <div className="mt-3 text-sm flex items-center justify-between bg-white dark:bg-black p-2 rounded border">
                        <span className="text-muted-foreground">Total calculado:</span>
                        <span className="font-bold">{bundlesNeeded} {bundlesNeeded === 1 ? "fardo" : "fardos"}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader className="pb-4">
              <CardTitle>3. Empilhamento de Sobras</CardTitle>
              <CardDescription>
                Quantos fardos parciais (pilhas pela metade) podem ser empilhados no mesmo espaço.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Select value={maxStackHeight} onValueChange={setMaxStackHeight}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">Não empilhar (1 por espaço)</SelectItem>
                  <SelectItem value="2">Até 2 fardos por pilha</SelectItem>
                  <SelectItem value="3">Até 3 fardos por pilha</SelectItem>
                  <SelectItem value="4">Até 4 fardos por pilha</SelectItem>
                </SelectContent>
              </Select>
            </CardContent>
          </Card>
        </div>
        
        <div className="lg:col-span-7">
          <Card className="h-full flex flex-col">
            <CardHeader>
              <CardTitle>Visualização da Carga</CardTitle>
            </CardHeader>
            <CardContent className="flex-1 flex flex-col">
              {!selectedTruck ? (
                <div className="flex-1 flex items-center justify-center border-2 border-dashed rounded-lg p-8 text-center text-muted-foreground">
                  Selecione um caminhão para ver a simulação.
                </div>
              ) : !packingResult ? (
                <div className="flex-1 flex items-center justify-center border-2 border-dashed rounded-lg p-8 text-center text-muted-foreground">
                  Adicione itens para visualizar o carregamento.
                </div>
              ) : (
                <div className="space-y-6 flex-1 flex flex-col">
                  {/* Status Banner */}
                  <div className={cn(
                    "p-4 rounded-lg flex items-start gap-3 transition-colors duration-500",
                    packingResult.overflow 
                      ? "bg-destructive/10 text-destructive border border-destructive/20" 
                      : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20"
                  )}>
                    {packingResultWithOverrides!.overflow ? (
                      <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
                    ) : (
                      <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <h4 className="font-semibold text-sm">
                        {packingResult.overflow ? "Atenção: A carga excede o limite!" : "Carga compatível"}
                      </h4>
                      <p className="text-sm opacity-90 mt-1">
                        Comprimento ocupado: <span className="font-bold">{packingResult.totalLength.toFixed(2)}m</span> de {selectedTruck.lengthMeters}m<br/>
                        Largura ocupada: <span className="font-bold">{packingResult.maxWidth.toFixed(2)}m</span> de {selectedTruck.widthMeters}m
                      </p>
                    </div>
                  </div>
                  
                  {stackedSlotsCount > 0 && (
                    <div className="flex items-center gap-2 text-sm bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20 rounded-lg px-3 py-2">
                      <Layers className="h-4 w-4 shrink-0" />
                      <span>
                        <span className="font-bold">{partialFardosCount} fardo(s) parcial(is)</span> combinado(s) em <span className="font-bold">{stackedSlotsCount} espaço(s)</span> empilhado(s) — procure as caixas com borda tracejada amarela e o selo <span className="font-bold">×N</span>.
                      </span>
                    </div>
                  )}
                  
                  {/* Canvas + External Legend */}
                  <div className="flex-1 flex flex-col lg:flex-row gap-4 min-h-[400px]">
                    {/* Canvas Container */}
                    <div className="flex-1 flex items-center justify-center bg-slate-100 dark:bg-slate-900 rounded-lg border overflow-hidden p-4 relative">
                      {/* Reset positions button */}
                      {hasOverrides && (
                        <button
                          onClick={resetAllPositions}
                          className="absolute top-2 right-2 z-10 text-xs bg-white dark:bg-slate-800 border rounded-md px-2 py-1 shadow-sm hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-muted-foreground"
                        >
                          ↺ Resetar posições
                        </button>
                      )}
                      {/* The Truck Bed */}
                      <div
                        ref={truckBedRef}
                        className={cn(
                          "relative bg-white dark:bg-slate-800 transition-all duration-500 shadow-sm border-2 select-none",
                          packingResultWithOverrides!.overflow ? "border-destructive" : "border-slate-300 dark:border-slate-600",
                          dragging?.hasMoved ? "cursor-grabbing" : ""
                        )}
                        style={{
                          width: `${selectedTruck.widthMeters * scale}px`,
                          height: `${selectedTruck.lengthMeters * scale}px`,
                        }}
                        onMouseMove={handleTruckMouseMove}
                        onMouseUp={handleTruckMouseUp}
                        onMouseLeave={handleTruckMouseUp}
                        onClick={() => setOpenPopoverId(null)}
                      >
                        {/* Truck Cab Indicator (Decorative) */}
                        <div className="absolute bottom-full left-1/2 -translate-x-1/2 w-3/4 h-12 bg-slate-200 dark:bg-slate-700 rounded-t-xl border-t border-l border-r border-slate-300 dark:border-slate-600 -mb-px flex items-center justify-center">
                          <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Cabine</span>
                        </div>
                        
                        {/* Packed Items */}
                         {packingResultWithOverrides!.packed.map((item) => {
                           const isDraggingThis = dragging?.itemId === item.id;
                           const displayX = isDraggingThis ? dragging!.liveX : item.x;
                           const displayY = isDraggingThis ? dragging!.liveY : item.y;
                           const isOverflowing = displayY + item.length > selectedTruck.lengthMeters || displayX + item.width > selectedTruck.widthMeters;
                           const isStacked = (item.layers?.length ?? 0) > 1;
                           const isRotated = rotations[item.id] ?? false;
                           const hasOverride = !!positionOverrides[item.id];
                           const lineItem = lineItems.find(l => l.id === item.lineItemId);
                           const bundle = lineItem ? bundles.find(b => b.id === lineItem.bundleId) : null;
                           return (
                             <div
                               key={item.id}
                               onMouseDown={(e) => handleItemMouseDown(e, item)}
                               onDoubleClick={() => hasOverride && resetItemPosition(item.id)}
                               onClick={(e) => {
                                 e.stopPropagation();
                                 if (justDraggedRef.current) { justDraggedRef.current = false; return; }
                                 if (!bundle) return;
                                 setOpenPopoverId(prev => prev === item.id ? null : item.id);
                               }}
                               className={cn(
                                   'absolute overflow-hidden flex flex-col group/item',
                                   isDraggingThis ? 'cursor-grabbing z-50 shadow-xl' : 'cursor-pointer',
                                   !isDraggingThis && 'shadow-sm',
                                   !isDraggingThis && 'transition-[left,top] duration-150',
                                   isStacked ? 'border-[3px] border-dashed border-amber-500 ring-2 ring-amber-400/50 z-10' : 'border border-black/20',
                                   isOverflowing && !isStacked && 'opacity-60 grayscale',
                                   isOverflowing && isStacked && 'opacity-80',
                                   openPopoverId === item.id && !isDraggingThis && 'ring-2 ring-white ring-offset-1 z-20'
                                 )}
                                 style={{
                                   left: `${displayX * scale}px`,
                                   top: `${displayY * scale}px`,
                                   width: `${item.width * scale}px`,
                                   height: `${item.length * scale}px`,
                                   backgroundColor: isStacked ? undefined : item.colorHex,
                                 }}
                               >
                                 {isStacked && (
                                   <div className="absolute top-0 right-0 bg-amber-500 text-white text-[8px] font-bold px-1 py-0.5 rounded-bl z-20 leading-none">
                                     ×{item.layers!.length}
                                   </div>
                                 )}
                                 <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover/item:opacity-100 transition-opacity z-30 pointer-events-none">
                                   <RotateCcw className="h-3 w-3 text-white drop-shadow-md" />
                                 </div>
                                 {hasOverride && !isDraggingThis && (
                                   <div className="absolute bottom-0 left-0 w-1.5 h-1.5 bg-white/70 rounded-tr-sm z-20" />
                                 )}
                                 {isStacked ? (
                                   item.layers!.map((layer, layerIndex) => (
                                     <div
                                       key={layerIndex}
                                       className={cn(
                                         'flex-1 flex items-center justify-center relative',
                                         layerIndex > 0 && 'border-t-2 border-dashed border-white/60'
                                       )}
                                       style={{ backgroundColor: layer.colorHex }}
                                     >
                                       <span className="text-[9px] font-bold text-white/90 drop-shadow-md truncate px-1">
                                         {layer.pieces} pçs
                                       </span>
                                     </div>
                                   ))
                                 ) : (
                                   <div className="flex-1 flex items-center justify-center">
                                     <span className="text-[10px] font-bold text-white/90 drop-shadow-md truncate px-1">
                                       {item.pieces} pçs
                                     </span>
                                   </div>
                                 )}
                               </div>

                           );
                         })}
                      </div>

                    </div>

                    {/* Sidebar: action panel (when selected) + meters legend */}
                    <div className="lg:w-56 shrink-0 space-y-3">

                      {/* Action panel — shown when a bundle is clicked */}
                      {openBundle && openPackedItem && (
                        <div className="border border-border rounded-lg bg-white dark:bg-slate-900 p-3">
                          <div className="flex items-center justify-between mb-2">
                            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide truncate">
                              {openBundle.name}
                            </p>
                            <button
                              onClick={() => setOpenPopoverId(null)}
                              className="text-muted-foreground hover:text-foreground transition-colors shrink-0 ml-1"
                              aria-label="Fechar"
                            >
                              ✕
                            </button>
                          </div>
                          <div className="flex flex-col gap-2">
                            <button
                              onClick={() => { setRotations(prev => ({ ...prev, [openPackedItem.id]: false })); setOpenPopoverId(null); }}
                              className={cn(
                                'flex items-center gap-3 p-2 rounded-md border text-left text-sm transition-colors',
                                !openIsRotated ? 'border-primary bg-primary/10 text-primary font-semibold' : 'border-border hover:bg-muted'
                              )}
                            >
                              <div
                                className="rounded-sm shrink-0 bg-current opacity-60"
                                style={{
                                  width: `${Math.min(28, Math.max(8, Math.round(openBundle.widthMeters * 20)))}px`,
                                  height: `${Math.min(28, Math.max(8, Math.round(openBundle.lengthMeters * 20)))}px`,
                                }}
                              />
                              <div>
                                <div className="font-medium leading-tight">Comprimento na frente</div>
                                <div className="text-xs text-muted-foreground">{openBundle.widthMeters}m × {openBundle.lengthMeters}m</div>
                              </div>
                            </button>
                            <button
                              onClick={() => { setRotations(prev => ({ ...prev, [openPackedItem.id]: true })); setOpenPopoverId(null); }}
                              className={cn(
                                'flex items-center gap-3 p-2 rounded-md border text-left text-sm transition-colors',
                                openIsRotated ? 'border-primary bg-primary/10 text-primary font-semibold' : 'border-border hover:bg-muted'
                              )}
                            >
                              <div
                                className="rounded-sm shrink-0 bg-current opacity-60"
                                style={{
                                  width: `${Math.min(28, Math.max(8, Math.round(openBundle.lengthMeters * 20)))}px`,
                                  height: `${Math.min(28, Math.max(8, Math.round(openBundle.widthMeters * 20)))}px`,
                                }}
                              />
                              <div>
                                <div className="font-medium leading-tight">Largura na frente</div>
                                <div className="text-xs text-muted-foreground">{openBundle.lengthMeters}m × {openBundle.widthMeters}m</div>
                              </div>
                            </button>
                          </div>
                          {/* Duplicate & Delete */}
                          <div className="mt-2 pt-2 border-t flex flex-col gap-1">
                            <button
                              disabled={!duplicateFreeSpot}
                              onClick={() => {
                                if (!openLineItem || !duplicateFreeSpot) return;
                                const newId = crypto.randomUUID();
                                const newPackedId = `${newId}-0`;
                                setLineItems(prev => [
                                  ...prev,
                                  { id: newId, bundleId: openLineItem.bundleId, pieces: openLineItem.pieces }
                                ]);
                                // Place the new item in the free spot immediately
                                setPositionOverrides(prev => ({ ...prev, [newPackedId]: duplicateFreeSpot }));
                                // Inherit the same rotation
                                if (openIsRotated) {
                                  setRotations(prev => ({ ...prev, [newPackedId]: true }));
                                }
                                setOpenPopoverId(null);
                              }}
                              className={cn(
                                "w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-sm transition-colors text-left",
                                duplicateFreeSpot
                                  ? "hover:bg-muted"
                                  : "opacity-40 cursor-not-allowed"
                              )}
                            >
                              <Copy className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                              <span>{duplicateFreeSpot ? "Duplicar fardo" : "Sem espaço para duplicar"}</span>
                            </button>
                            <button
                              onClick={() => {
                                if (!openLineItem) return;
                                setLineItems(prev => prev
                                  .map(l => l.id === openLineItem.id
                                    ? { ...l, pieces: l.pieces - openPackedItem.pieces }
                                    : l
                                  )
                                  .filter(l => l.pieces > 0)
                                );
                                setPositionOverrides(prev => {
                                  const next = { ...prev };
                                  delete next[openPackedItem.id];
                                  return next;
                                });
                                setOpenPopoverId(null);
                              }}
                              className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-sm hover:bg-destructive/10 text-destructive transition-colors text-left"
                            >
                              <Trash2 className="h-3.5 w-3.5 shrink-0" />
                              <span>Excluir fardo</span>
                            </button>
                            {openHasOverride && (
                              <button
                                onClick={() => { resetItemPosition(openPackedItem.id); setOpenPopoverId(null); }}
                                className="w-full text-xs text-muted-foreground hover:text-foreground text-center py-1.5 border-t mt-1 transition-colors"
                              >
                                ↺ Resetar posição deste fardo
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Metros por item
                      </h4>
                      <div className="space-y-2">
                        {lineSummaries.map((summary) => (
                          <div
                            key={summary.id}
                            className="flex items-center justify-between gap-2 text-sm border rounded-md px-3 py-2 bg-white dark:bg-slate-800"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: summary.colorHex }}
                              />
                              <span className="truncate">{summary.name}</span>
                            </div>
                            <span className="font-semibold shrink-0">{summary.metersUsed.toFixed(2)}m</span>
                          </div>
                        ))}
                      </div>

                      {spaceRemainingMeters !== null && (
                        <div
                          className={cn(
                            "flex items-center justify-between gap-2 text-sm rounded-md px-3 py-2 font-semibold",
                            spaceRemainingMeters < 0
                              ? "bg-destructive/10 text-destructive"
                              : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                          )}
                        >
                          <span>{spaceRemainingMeters < 0 ? "Excedente" : "Espaço restante"}</span>
                          <span>{Math.abs(spaceRemainingMeters).toFixed(2)}m</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>

    <div className="hidden print:block bg-white text-black p-8">
      <div className="mb-6 border-b-2 border-black pb-3">
        <h1 className="text-2xl font-bold">Plano de Carga — Carga Fácil</h1>
        <p className="text-sm mt-1">
          Gerado em {new Date().toLocaleDateString("pt-BR")} às {new Date().toLocaleTimeString("pt-BR")}
        </p>
      </div>

      {selectedTruck && packingResultWithOverrides ? (
        <>
          <div className="mb-6">
            <h2 className="text-base font-bold uppercase tracking-wide mb-2">Caminhão</h2>
            <table className="w-full border-collapse border border-black text-sm">
              <tbody>
                <tr>
                  <td className="border border-black px-3 py-1.5 font-semibold w-1/3">Nome</td>
                  <td className="border border-black px-3 py-1.5">{selectedTruck.name}</td>
                </tr>
                <tr>
                  <td className="border border-black px-3 py-1.5 font-semibold">Dimensões</td>
                  <td className="border border-black px-3 py-1.5">
                    {selectedTruck.lengthMeters}m (comprimento) x {selectedTruck.widthMeters}m (largura)
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="mb-6">
            <h2 className="text-base font-bold uppercase tracking-wide mb-2">Itens</h2>
            <table className="w-full border-collapse border border-black text-sm">
              <thead>
                <tr>
                  <th className="border border-black px-3 py-1.5 text-left">Item</th>
                  <th className="border border-black px-3 py-1.5 text-right">Peças</th>
                  <th className="border border-black px-3 py-1.5 text-right">Fardos</th>
                  <th className="border border-black px-3 py-1.5 text-right">Metros ocupados</th>
                </tr>
              </thead>
              <tbody>
                {lineSummaries.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="border border-black px-3 py-1.5 text-center">
                      Nenhum item adicionado.
                    </td>
                  </tr>
                ) : (
                  lineSummaries.map((summary) => {
                    const line = lineItems.find((l) => l.id === summary.id);
                    return (
                      <tr key={summary.id}>
                        <td className="border border-black px-3 py-1.5">{summary.name}</td>
                        <td className="border border-black px-3 py-1.5 text-right">{line?.pieces ?? 0}</td>
                        <td className="border border-black px-3 py-1.5 text-right">{summary.bundlesNeeded}</td>
                        <td className="border border-black px-3 py-1.5 text-right">{summary.metersUsed.toFixed(2)}m</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div>
            <h2 className="text-base font-bold uppercase tracking-wide mb-2">Resumo</h2>
            <table className="w-full border-collapse border border-black text-sm">
              <tbody>
                <tr>
                  <td className="border border-black px-3 py-1.5 font-semibold w-1/2">Comprimento utilizado</td>
                  <td className="border border-black px-3 py-1.5 text-right">
                    {packingResultWithOverrides!.totalLength.toFixed(2)}m de {selectedTruck.lengthMeters}m
                  </td>
                </tr>
                <tr>
                  <td className="border border-black px-3 py-1.5 font-semibold">Largura utilizada</td>
                  <td className="border border-black px-3 py-1.5 text-right">
                    {packingResultWithOverrides!.maxWidth.toFixed(2)}m de {selectedTruck.widthMeters}m
                  </td>
                </tr>
                <tr>
                  <td className="border border-black px-3 py-1.5 font-semibold">
                    {spaceRemainingMeters !== null && spaceRemainingMeters < 0 ? "Excedente" : "Espaço restante"}
                  </td>
                  <td className="border border-black px-3 py-1.5 text-right">
                    {spaceRemainingMeters !== null ? Math.abs(spaceRemainingMeters).toFixed(2) : "0.00"}m
                  </td>
                </tr>
                <tr>
                  <td className="border border-black px-3 py-1.5 font-semibold">Status</td>
                  <td className="border border-black px-3 py-1.5 text-right">
                    {packingResultWithOverrides!.overflow ? "Excede o limite do caminhão" : "Carga compatível"}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <p className="text-sm">Nenhum caminhão selecionado.</p>
      )}
    </div>
    </>
  );
}

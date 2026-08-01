import { useState, useEffect, useCallback } from "react";

export interface LineItem {
  id: string;
  bundleId: number | null;
  pieces: number;
}

interface CalculatorState {
  selectedTruckId: string;
  lineItems: LineItem[];
  maxStackHeight: string;
  rotations: Record<string, boolean>;
  positionOverrides: Record<string, { x: number; y: number }>;
}

const STORAGE_KEY = "carga-facil-calc";

function defaultState(): CalculatorState {
  return {
    selectedTruckId: "",
    lineItems: [{ id: crypto.randomUUID(), bundleId: null, pieces: 0 }],
    maxStackHeight: "2",
    rotations: {},
    positionOverrides: {},
  };
}

function loadState(): CalculatorState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw) as Partial<CalculatorState>;
    const def = defaultState();
    return {
      selectedTruckId: parsed.selectedTruckId ?? def.selectedTruckId,
      lineItems:
        Array.isArray(parsed.lineItems) && parsed.lineItems.length > 0
          ? parsed.lineItems
          : def.lineItems,
      maxStackHeight: parsed.maxStackHeight ?? def.maxStackHeight,
      rotations: parsed.rotations ?? def.rotations,
      positionOverrides: parsed.positionOverrides ?? def.positionOverrides,
    };
  } catch {
    return defaultState();
  }
}

function saveState(state: CalculatorState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // quota exceeded or private browsing — silently ignore
  }
}

export function useCalculatorState() {
  const [selectedTruckId, setSelectedTruckIdRaw] = useState<string>(
    () => loadState().selectedTruckId
  );
  const [lineItems, setLineItemsRaw] = useState<LineItem[]>(
    () => loadState().lineItems
  );
  const [maxStackHeight, setMaxStackHeightRaw] = useState<string>(
    () => loadState().maxStackHeight
  );
  const [rotations, setRotationsRaw] = useState<Record<string, boolean>>(
    () => loadState().rotations
  );
  const [positionOverrides, setPositionOverridesRaw] = useState<
    Record<string, { x: number; y: number }>
  >(() => loadState().positionOverrides);

  // Persist whenever any slice changes
  useEffect(() => {
    saveState({ selectedTruckId, lineItems, maxStackHeight, rotations, positionOverrides });
  }, [selectedTruckId, lineItems, maxStackHeight, rotations, positionOverrides]);

  const clearState = useCallback(() => {
    const fresh = defaultState();
    setSelectedTruckIdRaw(fresh.selectedTruckId);
    setLineItemsRaw(fresh.lineItems);
    setMaxStackHeightRaw(fresh.maxStackHeight);
    setRotationsRaw(fresh.rotations);
    setPositionOverridesRaw(fresh.positionOverrides);
    localStorage.removeItem(STORAGE_KEY);
  }, []);

  return {
    selectedTruckId,
    setSelectedTruckId: setSelectedTruckIdRaw,
    lineItems,
    setLineItems: setLineItemsRaw,
    maxStackHeight,
    setMaxStackHeight: setMaxStackHeightRaw,
    rotations,
    setRotations: setRotationsRaw,
    positionOverrides,
    setPositionOverrides: setPositionOverridesRaw,
    clearState,
  };
}

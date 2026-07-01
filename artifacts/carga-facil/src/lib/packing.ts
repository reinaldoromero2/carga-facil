export interface ItemLayer {
  name: string;
  colorHex: string;
  fraction: number;
  pieces: number;
}

export interface ItemToPack {
  id: string;
  width: number;
  length: number;
  name: string;
  colorHex: string;
  pieces: number;
  layers?: ItemLayer[];
}

export interface PackedItem {
  id: string;
  x: number;
  y: number;
  width: number;
  length: number;
  name: string;
  colorHex: string;
  pieces: number;
  layers?: ItemLayer[];
}

export function packItems(truckWidth: number, truckLength: number, items: ItemToPack[]) {
  let currentX = 0;
  let currentY = 0;
  let rowLength = 0;
  
  let maxWidth = 0;
  let totalLength = 0;
  
  const packed: PackedItem[] = [];
  
  for (const item of items) {
    // If it doesn't fit in current row width, move to next row
    // Also, handle the edge case where a single item is wider than the whole truck
    if (currentX + item.width > truckWidth && currentX > 0) {
      currentX = 0;
      currentY += rowLength;
      rowLength = 0;
    }
    
    packed.push({
      ...item,
      x: currentX,
      y: currentY,
    });
    
    currentX += item.width;
    rowLength = Math.max(rowLength, item.length);
    
    maxWidth = Math.max(maxWidth, currentX);
    totalLength = Math.max(totalLength, currentY + rowLength);
  }
  
  const overflow = totalLength > truckLength || maxWidth > truckWidth;
  
  return {
    packed,
    maxWidth,
    totalLength,
    overflow
  };
}

export interface PartialStack {
  id: string;
  name: string;
  colorHex: string;
  width: number;
  length: number;
  fraction: number;
  pieces: number;
}

/**
 * Pairs up leftover partial (half) bundles so that two partial stacks from
 * different line items can share the same footprint space, stacked one on
 * top of the other, instead of each taking up its own slot on the truck bed.
 * Any partial stack left unpaired at the end still occupies its own slot.
 */
export function combinePartialStacks(partials: PartialStack[]): ItemToPack[] {
  const sorted = [...partials];
  const combined: ItemToPack[] = [];
  
  let i = 0;
  while (i < sorted.length) {
    const first = sorted[i];
    const second = sorted[i + 1];
    
    if (second) {
      combined.push({
        id: `${first.id}+${second.id}`,
        name: `${first.name} + ${second.name}`,
        width: Math.max(first.width, second.width),
        length: Math.max(first.length, second.length),
        colorHex: first.colorHex,
        pieces: first.pieces + second.pieces,
        layers: [
          { name: first.name, colorHex: first.colorHex, fraction: first.fraction, pieces: first.pieces },
          { name: second.name, colorHex: second.colorHex, fraction: second.fraction, pieces: second.pieces },
        ],
      });
      i += 2;
    } else {
      combined.push({
        id: first.id,
        name: first.name,
        width: first.width,
        length: first.length,
        colorHex: first.colorHex,
        pieces: first.pieces,
        layers: [{ name: first.name, colorHex: first.colorHex, fraction: first.fraction, pieces: first.pieces }],
      });
      i += 1;
    }
  }
  
  return combined;
}

export interface ItemLayer {
  name: string;
  colorHex: string;
  fraction: number;
  pieces: number;
}

export interface ItemToPack {
  id: string;
  lineItemId: string;
  width: number;
  length: number;
  name: string;
  colorHex: string;
  pieces: number;
  layers?: ItemLayer[];
}

export interface PackedItem {
  id: string;
  lineItemId: string;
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

/**
 * Given items already placed on the truck bed (in the same left-to-right,
 * wrap-to-next-row order used by packItems), figures out how many additional
 * items of the given footprint (candidateWidth x candidateLength) could still
 * be placed before running out of truck length. Used for the "fill with the
 * max that fits in the remaining space" button on each line item.
 */
export function maxAdditionalFit(
  truckWidth: number,
  truckLength: number,
  existingItems: ItemToPack[],
  candidateWidth: number,
  candidateLength: number
): number {
  if (candidateWidth <= 0 || candidateLength <= 0 || truckWidth <= 0 || truckLength <= 0) {
    return 0;
  }

  let currentX = 0;
  let currentY = 0;
  let rowLength = 0;

  for (const item of existingItems) {
    if (currentX + item.width > truckWidth && currentX > 0) {
      currentX = 0;
      currentY += rowLength;
      rowLength = 0;
    }
    currentX += item.width;
    rowLength = Math.max(rowLength, item.length);
  }

  let count = 0;
  const MAX_ITERATIONS = 100000;

  while (count < MAX_ITERATIONS) {
    let testX = currentX;
    let testY = currentY;
    let testRowLength = rowLength;

    if (testX + candidateWidth > truckWidth && testX > 0) {
      testX = 0;
      testY += testRowLength;
      testRowLength = 0;
    }

    if (testY + candidateLength > truckLength) {
      break;
    }

    currentX = testX + candidateWidth;
    currentY = testY;
    rowLength = Math.max(testRowLength, candidateLength);
    count++;
  }

  return count;
}

export interface PartialStack {
  id: string;
  lineItemId: string;
  name: string;
  colorHex: string;
  width: number;
  length: number;
  fraction: number;
  pieces: number;
}

/**
 * Groups leftover partial (half) bundles so that up to `maxStackHeight`
 * partial stacks from different line items can share the same footprint
 * space, stacked one on top of the other, instead of each taking up its own
 * slot on the truck bed. Any partial stacks left over at the end (fewer than
 * `maxStackHeight`) still form a group and occupy a single shared slot.
 */
export function combinePartialStacks(partials: PartialStack[], maxStackHeight: number = 2): ItemToPack[] {
  const height = Math.max(1, Math.floor(maxStackHeight));
  const sorted = [...partials];
  const combined: ItemToPack[] = [];
  
  let i = 0;
  while (i < sorted.length) {
    const group = sorted.slice(i, i + height);
    
    if (group.length === 1) {
      const first = group[0];
      combined.push({
        id: first.id,
        lineItemId: first.lineItemId,
        name: first.name,
        width: first.width,
        length: first.length,
        colorHex: first.colorHex,
        pieces: first.pieces,
        layers: [{ name: first.name, colorHex: first.colorHex, fraction: first.fraction, pieces: first.pieces }],
      });
    } else {
      combined.push({
        id: group.map(g => g.id).join("+"),
        lineItemId: group[0].lineItemId,
        name: group.map(g => g.name).join(" + "),
        width: Math.max(...group.map(g => g.width)),
        length: Math.max(...group.map(g => g.length)),
        colorHex: group[0].colorHex,
        pieces: group.reduce((sum, g) => sum + g.pieces, 0),
        layers: group.map(g => ({ name: g.name, colorHex: g.colorHex, fraction: g.fraction, pieces: g.pieces })),
      });
    }
    
    i += height;
  }
  
  return combined;
}

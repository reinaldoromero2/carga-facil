export interface ItemToPack {
  id: string;
  width: number;
  length: number;
  name: string;
  colorHex: string;
}

export interface PackedItem {
  id: string;
  x: number;
  y: number;
  width: number;
  length: number;
  name: string;
  colorHex: string;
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

// Ceremony seating: rows of chairs either side of an aisle, facing the registrar table.
// Positions are percentages of the room (2000 x 1500 units), the same as the reception floor plan.
export const CEREMONY_ROWS = 20;
export const CEREMONY_ROW_SEATS = 5;

// Odd rows on the left of the aisle, even rows on the right, two rows to a line, front of the room at the top.
export function ceremonyRowSpot(index: number): { x: number; y: number } {
  const col = index % 2;
  const line = Math.floor(index / 2);
  const x = col === 0 ? 700 : 1300;
  const y = 300 + line * 115;
  return { x: +((x / 2000) * 100).toFixed(2), y: +Math.min(96, (y / 1500) * 100).toFixed(2) };
}

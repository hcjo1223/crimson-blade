/**
 * Zero-Allocation Spatial Hash Grid for 2D arena collision queries.
 * Uses pre-allocated flat Int32Arrays to avoid garbage collection during 60FPS combat.
 */
export class SpatialHashGrid {
  private readonly cellSize: number;
  private readonly cols: number;
  private readonly rows: number;
  private readonly maxPerCell: number;
  private readonly cells: Int32Array;
  private readonly counts: Int32Array;

  // Pre-allocated query result buffer
  public readonly queryResult: Int32Array;
  public queryCount = 0;

  constructor(width = 2400, height = 2400, cellSize = 120, maxPerCell = 32, maxEntities = 512) {
    this.cellSize = cellSize;
    this.cols = Math.ceil(width / cellSize);
    this.rows = Math.ceil(height / cellSize);
    this.maxPerCell = maxPerCell;

    const totalCells = this.cols * this.rows;
    this.cells = new Int32Array(totalCells * maxPerCell);
    this.counts = new Int32Array(totalCells);
    this.queryResult = new Int32Array(maxEntities);
  }

  public clear(): void {
    this.counts.fill(0);
  }

  public insert(entityIndex: number, x: number, y: number): void {
    const col = Math.max(0, Math.min(this.cols - 1, Math.floor(x / this.cellSize)));
    const row = Math.max(0, Math.min(this.rows - 1, Math.floor(y / this.cellSize)));
    const cellIdx = row * this.cols + col;
    const count = this.counts[cellIdx];
    if (count < this.maxPerCell) {
      this.cells[cellIdx * this.maxPerCell + count] = entityIndex;
      this.counts[cellIdx] = count + 1;
    }
  }

  /**
   * Populates `this.queryResult` and `this.queryCount` with entity indices inside the AABB around (x, y, radius).
   * Zero heap allocation.
   */
  public queryRadius(x: number, y: number, radius: number): number {
    this.queryCount = 0;
    const minCol = Math.max(0, Math.floor((x - radius) / this.cellSize));
    const maxCol = Math.min(this.cols - 1, Math.floor((x + radius) / this.cellSize));
    const minRow = Math.max(0, Math.floor((y - radius) / this.cellSize));
    const maxRow = Math.min(this.rows - 1, Math.floor((y + radius) / this.cellSize));

    for (let r = minRow; r <= maxRow; r++) {
      const rowOffset = r * this.cols;
      for (let c = minCol; c <= maxCol; c++) {
        const cellIdx = rowOffset + c;
        const count = this.counts[cellIdx];
        const base = cellIdx * this.maxPerCell;
        for (let i = 0; i < count; i++) {
          if (this.queryCount < this.queryResult.length) {
            this.queryResult[this.queryCount++] = this.cells[base + i];
          }
        }
      }
    }
    return this.queryCount;
  }
}

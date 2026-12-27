class Box<T extends int32 | float64> { v: T; constructor(v: T) { this.v = v; } @drop end(this: mut<Box<T>>): void { const v = int64(this.v); } }
export function run(): int32 { return 1; }
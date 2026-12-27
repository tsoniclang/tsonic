interface Shape { area(): float64; }
export function run(shapes: Shape[]): float64 { let sum = 0.0; for (const shape of shapes) sum = sum + shape.area(); return sum; }
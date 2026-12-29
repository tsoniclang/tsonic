function divide(a: float64, b: float64): float64 { return a / b; }
const missing: float64 = divide(0.0, 0.0);
const below: float64 = divide(-1.0, 0.0);
export function nan(): float64 { return missing; }
export function infinite(): float64 { return below; }
export function remainder(a: float64, b: float64): float64 { return a % b; }
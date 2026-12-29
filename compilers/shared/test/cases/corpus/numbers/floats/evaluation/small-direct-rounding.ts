function half(x: float64): float16 { return float16(x); }
function short(x: float64): bfloat16 { return bfloat16(x); }
const a: float16 = half(1.0004882812500002);
const b: bfloat16 = short(1.0039062500000002);
const c: float16 = 1.000488281250000000001;
const d: bfloat16 = 1.003906250000000000001;
export function direct(x: float64, y: float64): boolean {
  return a === 1.0009765625 && b === 1.0078125 && c === a && d === b && half(x) === a && short(y) === b
      && half(float64(float32(x))) === 1 && short(float64(float32(y))) === 1;
}
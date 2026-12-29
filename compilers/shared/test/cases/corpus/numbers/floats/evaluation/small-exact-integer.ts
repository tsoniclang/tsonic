function rounded(v: uint64): bfloat16 { return bfloat16(v); }
const first: bfloat16 = rounded(9259400833873739777);
export function integer(v: uint64): boolean {
  return rounded(v) === first && first === 9295429630892703744 && bfloat16(float64(v)) === 9223372036854775808;
}
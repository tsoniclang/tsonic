import { literal } from "common:pattern";
export function run(a: int32, b: int32, c: int32[]): int32 { let x = a / b / 2; x /= b; return (x) / b + c[0] / c[1] / 2; }
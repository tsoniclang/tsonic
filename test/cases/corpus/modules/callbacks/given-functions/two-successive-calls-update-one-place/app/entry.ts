import { run } from "g";
export function count(): int32 { let n: int32 = 3; run(() => { n = n * 2; }); return n; }
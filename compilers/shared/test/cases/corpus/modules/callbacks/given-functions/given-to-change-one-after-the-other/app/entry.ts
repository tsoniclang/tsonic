import { run } from "g";
export function f(): int32 { let n: int32 = 0; run(() => { n = 1; }); return n; }
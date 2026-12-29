import { startsWith } from "common:text";
function long(): string { let s = "x"; for (let i: int32 = 0; i < 15; i += 1) s = s + s; return s; }
function f(): uint32 { const s = long(); let k: uint32 = 0; for (let i: int32 = 0; i < 100000; i += 1) if (s.startsWith("xx")) k += 1; return k; }
export const total: uint32 = f();
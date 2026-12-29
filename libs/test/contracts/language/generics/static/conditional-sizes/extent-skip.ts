import { subtract } from "common:checked";
const w: uint32 = 1;
export function run(): uint32 { const a = new int32[w === 1 ? 2 : subtract(w, 2)](); return a.slice(0).len(); }
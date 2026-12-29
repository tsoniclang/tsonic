import { S } from "./s";
export { S };
export function run(x: int32): int32 { const s = new S(x); return s.get(); }
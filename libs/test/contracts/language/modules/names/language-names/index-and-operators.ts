import { Index } from "common:index";
class V { static [operators.add](a: V, b: V): V { return new V(); } }
export function run(a: int32[4], i: uint32): int32 { const v = new V() + new V(); const k = Index.from<4>(i); return k === null ? 0 : k.of(a); }
import { type Src, It } from "lib";
class Camera { readonly n: int32; constructor(n: int32) { this.n = n; } }
function first(s: mut<Src<Camera>>): int32 { const x = s.next(); return x === null ? 0 : x.n; }
export function run(): int32 { let s: Src<Camera> = new It<Camera>(); return first(s); }
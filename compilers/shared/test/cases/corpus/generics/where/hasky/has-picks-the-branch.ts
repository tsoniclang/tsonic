import { comptime, typefn, has } from "lang:comptime";
import { Add, Copy, Clone } from "lang:capabilities";
class Box<T> { readonly item: T; constructor(item: owned<T>) { this.item = move(item); } }
type Inside<X> = X extends Box<infer T> ? Inside<T> : X;
class Raw { readonly n: int32; constructor(n: int32) { this.n = n; } }
function kind<T>(x: T): int32 { if (has<Add>(x)) { return 1; } return 2; }
function go(): int32 { return kind(4) * 10 + kind(new Raw(1)); }
export function run(): int32 { return comptime(go()); }

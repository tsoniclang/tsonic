import { comptime, typefn, has } from "lang:comptime";
import { Add, Copy, Clone } from "lang:capabilities";
class Box<T> { readonly item: T; constructor(item: owned<T>) { this.item = move(item); } }
type Inside<X> = X extends Box<infer T> ? Inside<T> : X;
type Twice<F extends typefn<1>, T> = F<F<T>>;
function go(): int32 { let s = 0; for (let i: int32 = 0; i < 4; i += 1) { const b: Twice<Box, int32> = new Box<Box<int32>>(new Box<int32>(i)); s += b.item.item; } return s; }
export function run(): int32 { return comptime(go()); }

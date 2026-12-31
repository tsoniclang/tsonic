import { comptime, typefn, has } from "lang:comptime";
import { Add, Copy, Clone } from "lang:capabilities";
class Box<T> { readonly item: T; constructor(item: owned<T>) { this.item = move(item); } }
type Inside<X> = X extends Box<infer T> ? Inside<T> : X;
function total<F extends typefn<1>, T extends Add & Copy>(a: F<T>, read: (x: F<T>) => T): T { const v = read(a); return v + v; }
function go(): int32 { return total<Box, int32>(new Box<int32>(5), b => b.item); }
export function run(): int32 { return comptime(go()); }

import { comptime, typefn, has } from "lang:comptime";
import { Add, Copy, Clone } from "lang:capabilities";
class Box<T> { readonly item: T; constructor(item: owned<T>) { this.item = move(item); } }
type Inside<X> = X extends Box<infer T> ? Inside<T> : X;
function go(): int32 { const n = new Box<Box<Box<int32>>>(new Box<Box<int32>>(new Box<int32>(7))); const v: Inside<Box<Box<Box<int32>>>> = n.item.item.item; return v * 3; }
export function run(): int32 { return comptime(go()); }

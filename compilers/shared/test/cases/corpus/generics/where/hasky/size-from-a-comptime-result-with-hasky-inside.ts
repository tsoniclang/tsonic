import { comptime, typefn, has } from "lang:comptime";
import { Add, Copy, Clone } from "lang:capabilities";
class Box<T> { readonly item: T; constructor(item: owned<T>) { this.item = move(item); } }
type Inside<X> = X extends Box<infer T> ? Inside<T> : X;
function depth<N extends comptime<uint32>>(): uint32 { const b = new Box<Box<uint32>>(new Box<uint32>(N)); const v: Inside<Box<Box<uint32>>> = b.item.item; return v + 1; }
function width<N extends comptime<uint32>>(): uint32 { return N; }
export function run(): uint32 { const row: int32[depth<3>] = [1, 2, 3, 4]; let n: uint32 = 0; for (const x of row) { n += 1; } return n; }

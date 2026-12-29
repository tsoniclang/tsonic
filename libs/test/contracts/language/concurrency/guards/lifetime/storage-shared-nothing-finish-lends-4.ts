import { Arc } from "common:arc";
class V { a: borrow<int32, a>; b: borrow<int32, b>; constructor(a: int32, b: int32) { this.a = a; this.b = b; } }
function f<T>(x: owned<T>): Arc<T> { return new Arc<T>(move(x)); }
function g(x: int32): void { f<V>(new V(x, x)); }
export function main(): void {}
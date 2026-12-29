import { tied } from "tied";
class Affine { constructor() {} @drop end(this: mut<Affine>): void { tied(); } }
function send<T extends Send>(t: T): void {}
interface Go { go(): void; }
function make(): { a: Affine, b: int32 } { while (true) {} }
class A { constructor() {} m(): void { const { b } = make(); } }
export function f(a: A): void { send<A>(a); }
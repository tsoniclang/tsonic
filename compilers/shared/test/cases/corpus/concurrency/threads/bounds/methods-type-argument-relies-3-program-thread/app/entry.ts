import { tied } from "tied";
class Affine { constructor() {} @drop end(this: mut<Affine>): void { tied(); } }
function send<T extends Send>(t: T): void {}
class A { m(k: owned<Affine>): void { } }
function f(a: A): void { send<A>(a); }
export function main(): void {}
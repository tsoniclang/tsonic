import { tied } from "tied";
class Affine { constructor() {} @drop end(this: mut<Affine>): void { tied(); } }
function send<T extends Send>(t: T): void {}
export function f(own: A): void { send(own); }
class B { k: Affine; constructor(k: owned<Affine>) { this.k = move(k); } }
class A { constructor() {} m(b: mut<B>): void { b.k = new Affine(); } }
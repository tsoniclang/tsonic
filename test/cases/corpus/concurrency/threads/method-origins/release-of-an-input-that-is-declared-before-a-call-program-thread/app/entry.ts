import { tied } from "tied";
class Affine { constructor() {} @drop end(this: mut<Affine>): void { tied(); } }
function send<T extends Send>(t: T): void {}
class A { go(g: owned<Affine>, h: () => void): void { h(); } }
export function run(x: A): void { send(x); }
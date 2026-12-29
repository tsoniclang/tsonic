import { tied } from "tied";
class Affine { constructor() {} run(): void {} @drop end(this: mut<Affine>): void { tied(); } }
function send<T extends Send>(t: T): void {}
class A { go(g: owned<Affine>): void { g.run(); g = new Affine(); } }
export function run(x: A): void { send(x); }
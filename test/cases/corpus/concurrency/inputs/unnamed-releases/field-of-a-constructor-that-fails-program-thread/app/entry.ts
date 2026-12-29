import { tied } from "tied";
class Affine { constructor() {} @drop end(this: mut<Affine>): void { tied(); } }
function send<T extends Send>(t: T): void {}
interface Go { go(): void; }
function makeGo(): Go { while (true) {} }
class Q { g: Affine; n: int32; constructor(b: boolean) { this.g = new Affine(); if (b) throw new Error("no"); this.n = 1; } }
class A { constructor() {} m(): Q { return new Q(true); } }
export function f(a: A): void { send<A>(a); }
function send<T extends Sendable>(t: T): void {}
interface Go { go(): void; }
function makeGo(): Go { while (true) {} }
class Q { g: Go; n: int32; constructor(b: boolean) { this.g = makeGo(); if (b) throw new Error("no"); this.n = 1; } }
class A { constructor() {} m(): Q { return new Q(true); } }
export function f(a: A): void { send<A>(a); }
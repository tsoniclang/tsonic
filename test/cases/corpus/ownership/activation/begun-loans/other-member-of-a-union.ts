class Tx { n: int32; constructor() { this.n = 1; } @finish close(this: owned<Tx>): void {} }
function stop(): never { while (true) {} }
class A { constructor() {} }
function swap(x: mut<Tx | A>, n: int32): void { if (is<A>(x)) x = new Tx(); }
export function run(): void { let x: Tx | A = new A(); swap(x, is<Tx>(x) ? stop() : 0); }
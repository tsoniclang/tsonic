class Tx { n: int32; constructor() { this.n = 1; } @finish close(this: owned<Tx>): void {} }
function stop(): never { while (true) {} }
function fill<T>(x: mut<T | null>, v: owned<T>, n: int32): void { if (x === null) x = move(v); else stop(); }
export function run<T>(v: owned<T>): void { let x: T | null = null; fill<T>(x, move(v), x === null ? 0 : stop()); }
class Ticket { constructor() {} @finish close(this: owned<Ticket>): void {} }
function request(v: owned<Ticket>): void { run<Ticket>(move(v)); }

interface S { area(): int32; }
class A implements S { area(): int32 { throw new Error("x"); } }
function m<T extends S>(t: T): int32 { return t.area(); }
function e<T extends S>(t: owned<T>): int32 { return t.area(); }
export function f(): int32 { let n: int32 = 0; try { n = m<S>(new A()); } catch (x) { n = 1; } try { n += e<S>(new A()); } catch (x) { n += 2; } return n; }
class Ticket { constructor() {} @finish close(this: owned<Ticket>): void {} }
class Shape implements S {
    n: Ticket;
    fail: boolean;
    constructor(n: owned<Ticket>, fail: boolean) { this.n = move(n); this.fail = fail; }
    area(): int32 { if (this.fail) throw new Error("shape"); return 1; }
}
function request(v: owned<Shape>): int32 { return e<Shape>(move(v)); }

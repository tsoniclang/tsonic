interface S { area(): int32; }
export function e<T extends S>(t: owned<T>): int32 { t.area(); return 1; }
class Ticket { constructor() {} @finish close(this: owned<Ticket>): void {} }
class Shape implements S { n: Ticket; constructor(n: owned<Ticket>) { this.n = move(n); } area(): int32 { return 1; } }
function request(v: owned<Shape>): int32 { return e<Shape>(move(v)); }

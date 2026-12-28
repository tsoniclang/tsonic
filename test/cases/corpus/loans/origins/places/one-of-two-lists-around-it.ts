class Turns { all: (() => int32)[]; constructor() { this.all = []; } turn(this: mut<Turns>): void { const f = this.all.pop(); if (f !== null) this.all.push(move(f)); } }
class T { a: (() => int32)[]; b: (() => int32)[]; c: Turns; d: Turns; constructor() { this.a = []; this.b = []; this.c = new Turns(); this.d = new Turns(); }
    all(this: mut<T>): mut<(() => int32)[]> { return this.a; } turns(this: mut<T>): mut<Turns> { return this.c; }
    field(this: mut<T>): void { const f = this.a.pop(); if (f !== null) this.a.push(move(f)); } }
function turn(all: mut<(() => int32)[]>): void { const f = all.pop(); if (f !== null) all.push(move(f)); }
export function run(n: int32): int32 { let t = new T(); t.a.push(() => 2); t.c.all.push(() => 3); t.field(); turn(t.all()); t.turns().turn(); return n + t.a[0]() + t.c.all[0](); }
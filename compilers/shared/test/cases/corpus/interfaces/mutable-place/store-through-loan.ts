interface Shape { area(): int32; }
class Box implements Shape {
    n: int32;
    constructor(n: int32) { this.n = n; }
    area(): int32 { return this.n; }
}
class Holder { s: Shape; constructor(s: owned<Shape>) { this.s = move(s); } }
function input(h: mut<Holder>, n: int32): void { h.s = new Box(n); }
export function direct(n: int32): int32 { let x: Shape = new Box(n); x = new Box(n + 1); return x.area(); }
export function field(n: int32): int32 { let h = new Holder(new Box(n)); h.s = new Box(n + 1); input(h, 3); return h.s.area(); }
export function loan(n: int32): int32 {
    let x: Shape = new Box(n);
    { let s: mut<Shape> = x; s = new Box(n + 1); }
    return x.area();
}

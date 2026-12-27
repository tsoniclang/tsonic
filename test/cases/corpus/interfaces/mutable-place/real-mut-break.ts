interface Shape { area(): int32; }
class Box implements Shape {
    n: int32;
    constructor(n: int32) { this.n = n; }
    area(): int32 { return this.n; }
}
export function run(n: int32): int32 {
    let a = new Box(n);
    let b = new Box(n + 1);
    let x: Shape = move(a);
    let y: Shape = move(b);
    { let s: mut<Shape> = n === 8 ? x : y;
    while (true) { if (n === 8) { s = new Box(22); break; } s = new Box(23); break; }
    } return x.area() * 100 + y.area();
}
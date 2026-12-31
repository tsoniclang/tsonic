class A { x: int32; y: int32; constructor(x: int32, y: int32) { this.x = x; this.y = y; } }
class B { z: int32; constructor(z: int32) { this.z = z; } }
function total(u: A | B): int32 { return is<A>(u) ? u.x + u.y : u.z; }
function change(u: mut<A | B>): int32 {
    if (!is<A>(u)) return 0;
    let p: mut<int32> = u.x;
    p = 5;
    let sum: int32 = 0;
    for (let i: int32 = 0; i < 3; i += 1) {
        let q: mut<int32> = u.y;
        q = q + 1;
        sum += total(u);
    }
    return sum;
}
export function run(): int32 {
    let u: A | B = new A(1, 2);
    return change(u);
}

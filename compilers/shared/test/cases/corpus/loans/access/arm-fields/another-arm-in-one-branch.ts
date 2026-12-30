class A { x: int32; y: int32; constructor(x: int32, y: int32) { this.x = x; this.y = y; } }
class B { z: int32; constructor(z: int32) { this.z = z; } }
function change(u: mut<A | B>, other: boolean): int32 {
    if (!is<A>(u)) return 0;
    let p: mut<int32> = u.x;
    if (other) {
        p = p + 1;
        u = new B(4);
    } else {
        let q: mut<int32> = u.y;
        q = 7;
        p = q;
    }
    return is<A>(u) ? u.x * 10 + u.y : u.z;
}
export function run(): int32 {
    let u: A | B = new A(1, 2);
    let v: A | B = new A(1, 2);
    return change(u, true) * 100 + change(v, false);
}

class A { x: int32; y: int32; constructor(x: int32, y: int32) { this.x = x; this.y = y; } }
class B { z: int32; constructor(z: int32) { this.z = z; } }
function exchange(a: mut<int32>, b: mut<int32>): void { const old = a; a = b; b = old; }
function add(a: mut<int32>): void { a = a + 1; }
function change(u: mut<A | B>): void {
    if (is<A>(u)) { exchange(u.x, u.y); add(u.x); add(u.y); }
}
export function run(): int32 {
    let u: A | B = new A(1, 5);
    change(u);
    return is<A>(u) ? u.x * 10 + u.y : 0;
}

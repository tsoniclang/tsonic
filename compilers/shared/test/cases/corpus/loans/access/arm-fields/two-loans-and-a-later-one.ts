class A { x: int32; y: int32; w: int32; constructor(x: int32, y: int32) { this.x = x; this.y = y; this.w = 5; } }
class B { z: int32; constructor(z: int32) { this.z = z; } }
function change(u: mut<A | B>): void {
    if (is<A>(u)) {
        let p: mut<int32> = u.x;
        let q: mut<int32> = u.y;
        p = p + 1;
        let r: mut<int32> = u.w;
        q = q + p;
        r = r + q;
        p = p + r;
    }
}
export function run(): int32 {
    let u: A | B = new A(1, 2);
    change(u);
    return is<A>(u) ? u.x * 100 + u.y * 10 + u.w : 0;
}

class N { n: int32; constructor(n: int32) { this.n = n; } }
function add(x: mut<N>, by: int32): void { x.n += by; }
function check(n: int32): void { if (n > 1) { throw new Error("no"); } }
class Pair {
    a: N;
    b: N;
    constructor(flag: int32) {
        this.a = new N(1);
        try {
            check(flag);
            this.b = new N(2);
            this.touch();
            check(flag + 1);
        } catch (error) {
            this.a.n += 7;
            this.b = new N(3);
        }
        add(this.a, 10);
        add(this.b, 20);
        this.a.n += this.b.n;
    }
    touch(this: mut<Pair>): void { this.a.n += 100; }
}
export function run(flag: int32): int32 { const p = new Pair(flag); return p.a.n * 1000 + p.b.n; }

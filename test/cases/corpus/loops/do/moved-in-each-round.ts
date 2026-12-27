class B { n: int32; constructor(n: int32) { this.n = n; } }
function take(b: owned<B>): void {}
export function run(): int32 { const b = new B(1); let n: int32 = 0; do { take(move(b)); n += 1; } while (n < 2); return n; }
class B { n: int32; constructor(n: int32) { this.n = n; } }
function take(b: owned<B>): void {}
export function run(): int32 { const b = new B(1); a: for (let i: int32 = 0; i < 2; i += 1) { while (true) { take(move(b)); continue a; } } return 1; }
class A { n: int32; constructor() { this.n = 1; } }
function take(a: owned<A>): int32 { return a.n; }
function made(a: owned<A>): int32 { return take(move(a)) + take(move(a)); }
export function run(): int32 { return made(new A()); }
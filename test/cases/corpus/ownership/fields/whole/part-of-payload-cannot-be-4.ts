class Held { n: int32; constructor() { this.n = 1; } @drop end(this: mut<Held>): void { this.n = 0; } }
class Pair { a: Held; b: Held; constructor() { this.a = new Held(); this.b = new Held(); } }
class Plain { n: int32; constructor(n: int32) { this.n = n; } }
function run(x: owned<Pair | Plain>): void { if (is<Pair>(x)) { const a = move(x.a); } }
export function main(): void {}
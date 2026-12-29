class One { n: int32; constructor() { this.n = 1; } }
class Cell { one: One; constructor() { this.one = new One(); } }
function run(x: owned<Cell | null>): void { if (x !== null) { const one = move(x.one); } }
export function main(): void {}
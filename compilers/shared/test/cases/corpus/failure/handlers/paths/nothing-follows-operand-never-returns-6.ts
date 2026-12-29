function stop(): never { throw new Error("a"); }
class O { v: int32 | null; constructor() { this.v = null; } }
function f(o: mut<O>): int32 { o.v = 1 + stop(); }
export function main(): void {}
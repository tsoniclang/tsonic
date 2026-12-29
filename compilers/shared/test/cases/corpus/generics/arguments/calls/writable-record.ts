function pick(n: int32): int32 { return 1; }
function pick<T extends Plain>(n: mut<T>): int32 { return 2; }
class Pair implements Plain { x: int32; constructor() { this.x = 0; } }
export function run(): int32 { let x = new Pair(); return pick(x) - 1; }
export function main(): void {}

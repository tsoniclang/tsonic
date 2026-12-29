function pick(n: int32): int32 { return 1; }
function pick<T extends Plain>(n: mut<T>): int32 { return 2; }
class Pair { x: int32; constructor() { this.x = 0; } }
export function main(): void { let pair = new Pair(); const result = pick(pair.x); }

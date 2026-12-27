class H { constructor() {} run(k: () => void): void { k(); } }
function two<T extends Sendable>(n: int32, t: T): void {}
function f(a: H): void { two(1, a); }
export function main(): void {}
class H { constructor() {} run(k: () => void): void { k(); } }
class I { constructor() {} run(k: () => void): void { k(); } }
function two<T extends Sendable, U extends Sendable>(t: T, u: U): void {}
function f(a: H, b: I): void { two(a, b); }
export function main(): void {}
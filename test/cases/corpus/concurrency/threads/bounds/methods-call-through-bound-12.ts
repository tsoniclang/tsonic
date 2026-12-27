class H { constructor() {} run(k: () => void): void { k(); } }
function g<T extends Sendable>(t: T): void {}
function f(a: H): void { if (false) { g(a); } }
export function main(): void {}
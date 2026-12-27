class B { constructor() {} go<T extends Sendable>(t: T): void {} }
class H { constructor() {} run(k: () => void): void { k(); } }
function g(b: B, h: H): void { b.go(h); b.go<H>(h); }
export function main(): void {}
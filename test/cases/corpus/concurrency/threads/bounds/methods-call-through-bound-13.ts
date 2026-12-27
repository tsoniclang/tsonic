class H { constructor() {} run(k: () => void): void { k(); } }
class B<T extends Sendable> { constructor() {} }
function f(b: B<H>): void { }
export function main(): void {}
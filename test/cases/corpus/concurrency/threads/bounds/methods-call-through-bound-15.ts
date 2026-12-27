class H<X> { constructor() {} run(k: () => void): void { k(); } }
class B<T extends Sendable> { constructor() {} }
function f<Y>(b: B<H<Y>>): void { }
export function main(): void {}
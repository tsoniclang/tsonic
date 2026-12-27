class H { constructor() {} run(k: () => void): void { k(); } }
class B<T extends Sendable> { constructor() {} }
function g(): void { const b: B<H> | null = null; }
export function main(): void {}
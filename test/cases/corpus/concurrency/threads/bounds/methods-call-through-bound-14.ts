class H { constructor() {} run(k: () => void): void { k(); } }
class B<T extends Sendable> { constructor() {} }
class C { b: B<H> | null; constructor() { this.b = null; } }
export function main(): void {}
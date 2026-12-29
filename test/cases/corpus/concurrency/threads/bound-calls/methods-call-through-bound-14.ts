class H { constructor() {} run(k: () => void): void { k(); } }
class B<T extends Send> { constructor() {} }
class C { b: B<H> | null; constructor() { this.b = null; } }
export function main(): void {}
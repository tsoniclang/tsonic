class H { constructor() {} run(k: () => void): void { k(); } }
function mk<T extends Sendable>(): T | null { return null; }
function f(): void { const x: H | null = mk<H>(); }
export function main(): void {}
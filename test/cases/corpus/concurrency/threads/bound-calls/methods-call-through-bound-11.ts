class H { constructor() {} run(k: () => void): void { k(); } }
function mk<T extends Send>(): T | null { return null; }
function f(): void { const x: H | null = mk<H>(); }
export function main(): void {}
class H { constructor() {} run(k: () => void): void { k(); } }
function g<T extends Send>(t: T): void {}
function f(a: H): void { if (false) { g(a); } }
export function main(): void {}
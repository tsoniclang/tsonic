class H { constructor() {} run(k: () => void): void { k(); } }
function send<T extends Send>(t: T): void {}
function f(a: H, b: H): void { send(a); send(b); }
export function main(): void {}
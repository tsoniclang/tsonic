class H { constructor() {} run(k: () => void): void { k(); } }
function send<T extends Sendable>(t: T, u: T): void {}
function g(a: H, b: H): void { send(a, b); }
export function main(): void {}
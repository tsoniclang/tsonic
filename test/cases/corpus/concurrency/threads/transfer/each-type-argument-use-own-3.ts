class H { constructor() {} run(k: () => void): void { k(); } }
function send<T extends Sendable>(t: T | null): void {}
function g(a: H | null): void { send(a); }
export function main(): void {}
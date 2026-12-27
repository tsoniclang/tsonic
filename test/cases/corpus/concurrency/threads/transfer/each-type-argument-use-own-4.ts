class H { constructor() {} run(k: () => void): void { k(); } }
function send<T extends Sendable>(t: T): void {} const never1: boolean = false; function g(a: H): void { while (never1) { send(a); } }
export function main(): void {}
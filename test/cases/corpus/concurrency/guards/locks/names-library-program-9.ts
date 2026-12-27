class H { constructor() {} run(k: () => void): void { k(); } }
function send<T extends Sendable>(t: T): void {}
class U<X> { constructor() {} m(h: H): void { send(h); } }
export function main(): void {}
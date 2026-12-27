class H<X> { constructor() {} run(k: () => void): void { k(); } }
function send<T extends Sendable>(t: T): void {}
function g<X>(h: H<X>): void { send(h); }
export function main(): void {}
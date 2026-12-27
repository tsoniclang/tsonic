function send<T extends Sendable>(t: T): void {}
function g<X>(h: X): void { send(h); }
export function main(): void {}
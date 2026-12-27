function send<T extends Sendable>(t: T): void {}
function g<X extends Sendable>(h: X): void { send(h); }
export function main(): void {}
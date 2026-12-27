function send<T extends Shareable>(t: T): void {}
function g<X extends Sendable>(h: X): void { send(h); }
export function main(): void {}
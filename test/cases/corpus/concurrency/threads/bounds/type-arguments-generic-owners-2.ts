function send<T extends Sendable>(t: T): void {}
function g(h: () => void): void { send(h); }
export function main(): void {}
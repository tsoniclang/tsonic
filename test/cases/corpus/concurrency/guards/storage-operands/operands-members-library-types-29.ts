function send<T extends Sendable>(t: T): void {}
class A { m(k: () => void): void { k(); } }
function f(a: A): void { send(a); }
export function main(): void {}
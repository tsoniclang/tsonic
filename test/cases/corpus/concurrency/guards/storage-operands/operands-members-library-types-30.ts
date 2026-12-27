function send<T extends Sendable>(t: T): void {}
class A { m(k: () => void): void { k(); } }
function f(a: A): void { send(a); send(a); send<A>(a); }
export function main(): void {}
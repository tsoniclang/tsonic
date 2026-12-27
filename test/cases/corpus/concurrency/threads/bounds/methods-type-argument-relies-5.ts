function send<T extends Sendable>(t: T): void {}
class A { private m(k: () => void): void { k(); } }
function f(a: A): void { send<A>(a); send(a); }
export function main(): void {}
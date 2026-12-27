function send<T extends Sendable>(t: T): void {}
function call(k: () => void): void { k(); }
class A { m(): void { call((): void => {}); } }
function f(a: A): void { send<A>(a); }
export function main(): void {}